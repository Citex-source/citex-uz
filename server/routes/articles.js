import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { Op, fn, col, literal, QueryTypes } from 'sequelize'
import Article from '../models/Article.js'
import ArticleAuthor from '../models/ArticleAuthor.js'
import ArticleKeyword from '../models/ArticleKeyword.js'
import ActivityLog from '../models/ActivityLog.js'
import Journal from '../models/Journal.js'
import Author from '../models/Author.js'
import { auth, admin, optionalAuth } from '../middleware/auth.js'
import { canReadFullText, canDownload, getMaxArticlesPerMonth } from '../utils/planLimits.js'
import { articleIncludes, articleListIncludes, saveArticleChildren } from '../utils/articleHelpers.js'
import { JWT_SECRET } from '../config/jwt.js'
import { sequelize } from '../config/db.js'
import { upload, pdfUpload } from '../middleware/upload.js'
import crypto from 'crypto'
import { formatCitation, CITATION_FORMATS } from '../utils/citations.js'
import { ragFetch } from '../utils/ragClient.js'
import { getCachedSmartSearch, setCachedSmartSearch } from '../utils/ragCache.js'
import { enrichArticleWithLanguages } from '../utils/multilingual.js'
import fs from 'fs/promises'
import path from 'path'

const SUBMISSION_UPLOAD_DIR = '/root/lend/inlibrary/uploads/submissions'

async function ensureSubmissionDir() {
  try { await fs.mkdir(SUBMISSION_UPLOAD_DIR, { recursive: true }) } catch {}
}

async function runPlagiarismCheck(pdfBuffer, originalName, userId) {
  // Internal call — always use strict mode for submissions (editors want every
  // hit, not just the near-duplicates). user_id enables self-overlap metric.
  const fd = new FormData()
  fd.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), originalName || 'submission.pdf')
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 120000)
  try {
    const params = new URLSearchParams({ mode: 'strict' })
    if (userId) params.set('user_id', String(userId))
    const resp = await ragFetch(`/api/rag/plagiarism-check?${params.toString()}`, {
      method: 'POST', body: fd, signal: ac.signal,
    })
    clearTimeout(timer)
    if (!resp.ok) return null
    return await resp.json()
  } catch (e) {
    clearTimeout(timer)
    console.error('plagiarism check failed:', e.message)
    return null
  }
}

const router = Router()

const SORT_MAP = {
  '-publishedAt': [['publishedAt', 'DESC']],
  'publishedAt': [['publishedAt', 'ASC']],
  '-views': [['views', 'DESC']],
  'views': [['views', 'ASC']],
  '-createdAt': [['createdAt', 'DESC']],
  'createdAt': [['createdAt', 'ASC']],
  '-title': [['title', 'DESC']],
  'title': [['title', 'ASC']],
  '-metrics.citations': [['metricsCitations', 'DESC']],
  'metrics.citations': [['metricsCitations', 'ASC']],
  'popular': [['views', 'DESC']],
  '-popular': [['views', 'DESC']],
}

async function resolveAdminOpt(req) {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (!token) return false
    const { id } = jwt.verify(token, JWT_SECRET)
    const user = await (await import('../models/User.js')).default.findByPk(id)
    if (!user) return false
    return user.role === 'admin' || user.role === 'superadmin'
  } catch { return false }
}

// Кэш COUNT(*) для списка/браузинга: COUNT по 654к ~1.4с «холодный», а ingest-воркеры
// (scihub/nipple) постоянно пишут в articles → MySQL query-cache инвалидируется → пересчёт
// на каждый запрос. App-level кэш (TTL 60с) по сигнатуре where убирает это. total для
// пагинации не обязан быть секунда-в-секунду точным.
const _countCache = new Map()
const _COUNT_TTL = 60 * 1000
async function cachedCount(where) {
  let key
  try { key = JSON.stringify(where) } catch { return Article.count({ where }) }
  const hit = _countCache.get(key)
  if (hit && Date.now() - hit.t < _COUNT_TTL) return hit.v
  const v = await Article.count({ where })
  _countCache.set(key, { v, t: Date.now() })
  if (_countCache.size > 300) { // простая эвикция старых
    const now = Date.now()
    for (const [k, e] of _countCache) if (now - e.t > _COUNT_TTL) _countCache.delete(k)
  }
  return v
}

// Get all articles
router.get('/', async (req, res) => {
  try {
    const { category, journal, search, status, author, journalName, yearFrom, yearTo, type } = req.query
    const sortRaw = req.query.sort || '-publishedAt'
    const order = SORT_MAP[sortRaw] || SORT_MAP['-publishedAt']
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 12))

    const where = {}
    let ftRankedIds = null  // ранжированные id из FULLTEXT-поиска → ORDER BY FIELD
    const isAdmin = await resolveAdminOpt(req)
    if (isAdmin && status === 'all') { /* no filter */ }
    else if (isAdmin && status) where.status = status
    else where.status = 'approved'

    if (category) where.categoryName = category
    if (journal) where.journalId = journal
    if (journalName) where.journalName = { [Op.like]: `%${journalName}%` }
    if (type) where.journalName = { [Op.like]: `%${type}%` }
    // futureGuard применяется ТОЛЬКО к findAll (отображаемым строкам), НЕ к count:
    // `publishedAt IS NULL OR <= X` рушит индекс → COUNT по 654к = 1.4с. Битых будущих
    // дат (опечатки 2914 и т.п.) единицы — на total для пагинации не влияют.
    let futureGuard = null
    if (yearFrom || yearTo) {
      const yf = yearFrom ? new Date(`${yearFrom}-01-01`) : new Date('1900-01-01')
      const yt = yearTo ? new Date(`${yearTo}-12-31`) : new Date('2099-12-31')
      where.publishedAt = { [Op.between]: [yf, yt] }  // реальный фильтр — в count тоже
    } else if (!isAdmin) {
      const maxAllowed = new Date()
      maxAllowed.setFullYear(maxAllowed.getFullYear() + 1)
      futureGuard = { [Op.or]: [{ [Op.is]: null }, { [Op.lte]: maxAllowed }] }
    }

    // Determine if user is authenticated
    let isAuthenticated = false
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (token) {
      try { jwt.verify(token, JWT_SECRET); isAuthenticated = true } catch {}
    }

    // Author-only filter (from advanced search)
    if (author && !search) {
      const authorArticleIds = await ArticleAuthor.findAll({
        attributes: ['articleId'],
        where: { name: { [Op.like]: `%${author}%` } },
        raw: true,
      })
      const auIds = authorArticleIds.map(r => r.articleId)
      if (auIds.length) {
        where.id = { [Op.in]: auIds }
      } else {
        return res.json({ articles: [], total: 0, page: 1, pages: 0 })
      }
    }

    // ─── SMART SEARCH ──────────────────────────────────────────────────────
    // smart=1 (или дефолт когда SEARCH_SMART_DEFAULT=on) → semantic через rag-service.
    // Возвращает article_id'шки с релевантностью; mySQL подгружает их в том же порядке.
    // Fallback на LIKE если semantic вернул 0 или произошла ошибка/таймаут.
    let smartArticleIds = null      // null = не используем, []= пусто (fallback), [...] = используем порядок
    let smartScores = null           // map: article_id → score (для опционального ranking)
    const smartFlag = String(req.query.smart ?? (process.env.SEARCH_SMART_DEFAULT === 'on' ? '1' : '0')).toLowerCase()
    const useSmart = search && search.length >= 3 && (smartFlag === '1' || smartFlag === 'on' || smartFlag === 'true')

    if (useSmart) {
      // Cache в Redis на 10 мин — повторные запросы мгновенно
      const cached = await getCachedSmartSearch(search).catch(() => null)
      if (cached && Array.isArray(cached.ids) && cached.ids.length) {
        smartArticleIds = cached.ids
        smartScores = cached.scores
        if (process.env.SEARCH_DEBUG === 'on') {
          console.log(`[search] smart "${search}" → ${smartArticleIds.length} ids (cached)`)
        }
      } else {
        const useRerank = (process.env.SEARCH_SMART_RERANK || 'on').toLowerCase() === 'on'
        try {
          const hyResp = await ragFetch('/api/rag/hybrid-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: search,
              top_k: useRerank ? 20 : 40,
              fetch_each: 40,
              rerank: useRerank,
              rerank_pool: useRerank ? 30 : undefined,
            }),
            signal: AbortSignal.timeout(parseInt(process.env.SEARCH_SMART_TIMEOUT_MS || '8000', 10)),
          })
          if (hyResp.ok) {
            const data = await hyResp.json()
            const ids = []
            const scores = {}
            const MIN_SCORE = parseFloat(process.env.SEARCH_MIN_SCORE || '0.3')
            for (const r of (data.results || [])) {
              const aid = r.article_id
              const score = r.score || 0
              if (aid != null
                  && score >= MIN_SCORE
                  && (r.collection === 'inlibrary_articles' || r.source_type === 'article')) {
                if (scores[aid] == null) ids.push(aid)
                if ((scores[aid] || 0) < score) scores[aid] = score
              }
            }
            if (ids.length) {
              smartArticleIds = ids
              smartScores = scores
              await setCachedSmartSearch(search, { ids, scores })
              if (process.env.SEARCH_DEBUG === 'on') {
                console.log(`[search] smart "${search}" → ${ids.length} ids`)
              }
            }
          }
        } catch (e) {
          if (process.env.SEARCH_DEBUG === 'on') console.warn('[search] smart err:', e.message?.slice(0, 100))
        }
      }
    }

    if (search) {
      if (smartArticleIds && smartArticleIds.length) {
        // ★ Semantic path: фильтруем по top-N article_ids от Qdrant
        where[Op.and] = [...(where[Op.and] || []), { id: { [Op.in]: smartArticleIds } }]
      } else {
        // ★ FULLTEXT-поиск через готовые индексы (ft_title_abstract / article_keywords_keyword / ft_author_name)
        //   Раньше LIKE %term% — full-scan по 654к+1.4М+1М = ~7-22с. MATCH AGAINST → ~0.01с.
        //   Получаем РАНЖИРОВАННЫЕ id (как smart-путь), затем id IN + ORDER BY FIELD —
        //   нельзя класть MATCH в ORDER BY внешнего запроса (Sequelize оборачивает в подзапрос → нет ft-индекса).
        const term = search.trim()
        if (term.length >= 3) {
          const esc = sequelize.escape(term)
          const [taRows, kwRows, auRows] = await Promise.all([
            sequelize.query(`SELECT id FROM articles WHERE MATCH(title,abstract) AGAINST(${esc} IN NATURAL LANGUAGE MODE) ORDER BY MATCH(title,abstract) AGAINST(${esc} IN NATURAL LANGUAGE MODE) DESC LIMIT 500`, { type: QueryTypes.SELECT }),
            sequelize.query(`SELECT DISTINCT articleId AS id FROM article_keywords WHERE MATCH(keyword) AGAINST(${esc} IN NATURAL LANGUAGE MODE) LIMIT 500`, { type: QueryTypes.SELECT }),
            sequelize.query(`SELECT DISTINCT articleId AS id FROM article_authors WHERE MATCH(name) AGAINST(${esc} IN NATURAL LANGUAGE MODE) LIMIT 500`, { type: QueryTypes.SELECT }),
          ])
          // Мерж с сохранением ранга: сперва title/abstract-релевантность, затем keyword, затем author
          const seen = new Set(); const ranked = []
          for (const arr of [taRows, kwRows, auRows]) for (const r of arr) { if (r.id != null && !seen.has(r.id)) { seen.add(r.id); ranked.push(r.id) } }
          if (ranked.length) {
            where[Op.and] = [...(where[Op.and] || []), { id: { [Op.in]: ranked } }]
            ftRankedIds = ranked
          } else {
            where[Op.and] = [...(where[Op.and] || []), { id: -1 }] // совпадений нет
          }
        } else {
          // Запрос <3 символов — FULLTEXT не индексирует короткие токены, обычный LIKE по title/abstract
          const like = `%${term}%`
          where[Op.or] = [{ title: { [Op.like]: like } }, { abstract: { [Op.like]: like } }]
        }
      }
    }

    // Smart search: сортируем по relevance (порядку smartArticleIds), а не по дате
    let queryOrder = order
    if (smartArticleIds && smartArticleIds.length) {
      // MySQL FIELD(id, ...) сохраняет порядок Qdrant
      queryOrder = [literal(`FIELD(\`Article\`.\`id\`, ${smartArticleIds.join(',')})`)]
    } else if (ftRankedIds && ftRankedIds.length && !req.query.sort) {
      // Поиск через FULLTEXT — сохраняем порядок релевантности через FIELD(id, ...)
      queryOrder = [literal(`FIELD(\`Article\`.\`id\`, ${ftRankedIds.join(',')})`)]
    }

    // ★ Раздельный count+findAll вместо findAndCountAll(distinct:true).
    //   distinct делал COUNT(DISTINCT id) ПО JOIN-у авторов → ~1.6с на 654к (узкое место под нагрузкой).
    //   where фильтрует только колонки Article (author-фильтр уже сведён к id IN ...), join для count НЕ нужен →
    //   простой Article.count ~110мс. findAll(12) с include — отдельно, быстро. Итого ~1.6с → ~0.2с.
    // count — по where БЕЗ futureGuard (быстро+кэш); findAll — с futureGuard (корректные строки)
    const findWhere = futureGuard ? { ...where, publishedAt: futureGuard } : where
    const [total, articles] = await Promise.all([
      cachedCount(where),
      Article.findAll({
        where: findWhere,
        order: queryOrder,
        offset: (pageNum - 1) * limitNum,
        limit: limitNum,
        include: articleListIncludes,
      }),
    ])

    // Enrich authors with profile links (shared for both auth and unauth paths)
    const authorNames = new Set()
    for (const a of articles) {
      const authors = a.ArticleAuthors || []
      for (const au of authors) if (au.name) authorNames.add(au.name)
    }
    const authorProfiles = authorNames.size > 0
      ? await Author.findAll({ where: { name: { [Op.in]: [...authorNames] } }, attributes: ['id', 'name'], raw: true })
      : []
    const authorMap = new Map(authorProfiles.map(a => [a.name, a.id]))

    // For unauthenticated search: return limited fields (no full text, no pdfUrl) but with authorId
    if (search && !isAuthenticated) {
      const limited = articles.map(a => {
        const doc = a.toJSON()
        const enrichedAuthors = (doc.ArticleAuthors || doc.authors || []).map(au => {
          const plain = au.toJSON ? au.toJSON() : au
          return { ...plain, authorId: authorMap.get(plain.name) || null }
        })
        return {
          id: doc.id,
          title: doc.title,
          abstract: doc.abstract ? doc.abstract.substring(0, 200) : '',
          categoryName: doc.categoryName,
          journalName: doc.journalName,
          publishedAt: doc.publishedAt,
          authors: enrichedAuthors,
          ArticleAuthors: enrichedAuthors,
        }
      })
      return res.json({ articles: limited, total, page: pageNum, pages: Math.ceil(total / limitNum) })
    }

    // Hide external PDF URLs + add author profile IDs
    const cleaned = articles.map(a => {
      const doc = a.toJSON ? a.toJSON() : a
      if (doc.pdfUrl && doc.pdfUrl.startsWith('http')) {
        doc.pdfUrl = `/api/articles/${doc.id}/pdf-proxy`
      }
      // Add authorId to each author for clickable profiles
      if (doc.ArticleAuthors) {
        doc.ArticleAuthors = doc.ArticleAuthors.map(au => {
          const plain = au.toJSON ? au.toJSON() : au
          return { ...plain, authorId: authorMap.get(plain.name) || null }
        })
      }
      return doc
    })
    res.json({ articles: cleaned, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// My submissions
router.get('/my-submissions', auth, async (req, res) => {
  try {
    const limitNum = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)

    const { count: total, rows: articles } = await Article.findAndCountAll({
      where: { submittedBy: req.user.id },
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
      include: articleIncludes,
      distinct: true,
    })
    res.json({ articles, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Moderation
router.get('/moderation', auth, admin, async (req, res) => {
  try {
    const { status = 'pending' } = req.query
    const where = status === 'all' ? {} : { status }
    const articles = await Article.findAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: 200,
      include: articleIncludes,
    })
    res.json(articles)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Get single article
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id, {
      include: [
        ...articleIncludes,
        { model: Journal },
      ],
    })
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })

    // Non-admin users can only view approved articles
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')
    const isOwner = req.user && article.submittedBy === req.user.id
    if (!isAdmin && !isOwner && article.status !== 'approved') {
      return res.status(404).json({ message: 'Статья не найдена' })
    }

    if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'superadmin')) {
      await article.increment('views')
    }

    const doc = article.toJSON()
    const canFull = canReadFullText(req.user) || isAdmin || isOwner
    if (!canFull) {
      // Полный текст по подписке: не отдаём ни контент, ни PDF (иначе pdf-proxy = утечка full-text)
      doc.content = []
      doc.pdfUrl = ''
      doc.fullTextLocked = true
    }
    // Strip server-side-only fields from public response
    if (!isAdmin && !isOwner) {
      delete doc.submissionPdfPath
      delete doc.plagiarismResult
    }
    // Hide external PDF URLs — use proxy instead (только для тех, кому доступен full-text)
    if (doc.pdfUrl && doc.pdfUrl.startsWith('http')) {
      doc.pdfUrl = `/api/articles/${doc.id}/pdf-proxy`
    }

    // Enrich authors with profile IDs (same as list endpoint)
    const authorNames = (doc.authors || []).map(a => a.name).filter(Boolean)
    if (authorNames.length > 0) {
      const authorProfiles = await Author.findAll({
        where: { name: { [Op.in]: authorNames } },
        attributes: ['id', 'name'],
        raw: true,
      })
      const authorMap = new Map(authorProfiles.map(a => [a.name, a.id]))
      doc.authors = doc.authors.map(a => ({ ...a, authorId: authorMap.get(a.name) || null }))
      if (doc.ArticleAuthors) {
        doc.ArticleAuthors = doc.ArticleAuthors.map(a => {
          const plain = typeof a === 'object' ? a : {}
          return { ...plain, authorId: authorMap.get(plain.name) || null }
        })
      }
    }

    // Multilingual enrichment — detect language of title/abstract,
    // split embedded multilingual abstract into per-language blocks.
    const enriched = enrichArticleWithLanguages(doc)

    res.json(enriched)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Translate title+abstract via AIMETRO LLM, кешируем в article_translations
const VALID_LOCALES = ['ru', 'uz', 'en']

async function callLlmTranslate(text, targetLang, kind = 'text') {
  const langName = { ru: 'Russian', uz: 'Uzbek (Latin script)', en: 'English' }[targetLang] || targetLang
  const sys = `You are a professional academic translator. Translate the given ${kind} to ${langName}. Preserve scientific terminology and proper names. Return ONLY the translation — no quotes, no preamble, no explanations.`
  const maxTokens = Math.min(8000, Math.max(500, text.length * 2))

  // 1) AIMETRO (primary)
  const aimetroKey = process.env.AIMETRO_API_KEY
  const aimetroUrl = process.env.AIMETRO_API_URL || 'https://api.openai.com/v1/chat/completions'
  const aimetroModel = process.env.AIMETRO_FAST_MODEL || process.env.AIMETRO_DRAFT_MODEL || 'gpt-5.2'
  if (aimetroKey) {
    try {
      const resp = await fetch(aimetroUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${aimetroKey}` },
        body: JSON.stringify({
          model: aimetroModel,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: text },
          ],
          max_tokens: maxTokens,
          temperature: 0.2,
        }),
      })
      if (resp.ok) {
        const data = await resp.json()
        const out = data?.choices?.[0]?.message?.content || ''
        if (out) return { text: out.trim(), model: aimetroModel, provider: 'aimetro' }
      } else {
        console.warn(`[translate] AIMETRO ${resp.status}, trying Gemini`)
      }
    } catch (e) {
      console.warn(`[translate] AIMETRO err:`, e.message)
    }
  }

  // 2) Gemini direct (fallback)
  const geminiKey = process.env.GEMINI_API_KEY
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  if (geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text }] }],
          systemInstruction: { parts: [{ text: sys }] },
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.2 },
        }),
      })
      if (resp.ok) {
        const data = await resp.json()
        const out = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || ''
        if (out) return { text: out.trim(), model: geminiModel, provider: 'gemini' }
      } else {
        const err = await resp.text().catch(() => '')
        console.warn(`[translate] Gemini ${resp.status}:`, err.slice(0, 200))
      }
    } catch (e) {
      console.warn(`[translate] Gemini err:`, e.message)
    }
  }

  // 3) OpenRouter (last resort)
  const orKey = process.env.OPENROUTER_API_KEY
  const orModel = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3-nano-30b-a3b:free'
  if (orKey) {
    try {
      const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${orKey}`,
          'HTTP-Referer': 'https://inlibrary.sbs',
        },
        body: JSON.stringify({
          model: orModel,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: text }],
          max_tokens: maxTokens,
          temperature: 0.2,
        }),
      })
      if (resp.ok) {
        const data = await resp.json()
        const out = data?.choices?.[0]?.message?.content || ''
        if (out) return { text: out.trim(), model: orModel, provider: 'openrouter' }
      }
    } catch (e) {
      console.warn(`[translate] OpenRouter err:`, e.message)
    }
  }

  throw new Error('All LLM providers unavailable')
}

router.post('/:id/translate', optionalAuth, async (req, res) => {
  try {
    const articleId = parseInt(req.params.id, 10)
    const target = String(req.query.to || req.body?.to || '').toLowerCase().trim()
    if (!articleId) return res.status(400).json({ message: 'bad id' })
    if (!VALID_LOCALES.includes(target)) {
      return res.status(400).json({ message: `to must be one of ${VALID_LOCALES.join(', ')}` })
    }

    // Cache check
    const [cached] = await sequelize.query(
      'SELECT title, abstract, source_lang, model, created_at FROM article_translations WHERE articleId=? AND locale=? LIMIT 1',
      { replacements: [articleId, target], type: 'SELECT' }
    )
    if (cached) {
      return res.json({
        cached: true,
        locale: target,
        title: cached.title,
        abstract: cached.abstract,
        source_lang: cached.source_lang,
      })
    }

    // Fetch article
    const article = await Article.findByPk(articleId)
    if (!article) return res.status(404).json({ message: 'not found' })
    if (article.status !== 'approved') {
      const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')
      const isOwner = req.user && article.submittedBy === req.user.id
      if (!isAdmin && !isOwner) return res.status(404).json({ message: 'not found' })
    }

    const enriched = enrichArticleWithLanguages(article.toJSON())
    const sourceLang = enriched.language_primary

    // Если нужный язык уже в детектированных — вернуть его (без LLM)
    if (sourceLang === target) {
      return res.json({
        cached: false, no_translation_needed: true, locale: target,
        title: article.title,
        abstract: article.abstract,
        source_lang: sourceLang,
      })
    }
    // Если детектор уже распознал target внутри embedded multilingual — отдадим его
    if (enriched.title_by_lang?.[target] || enriched.abstract_by_lang?.[target]) {
      return res.json({
        cached: false, no_translation_needed: true, locale: target,
        title: enriched.title_by_lang?.[target] || article.title,
        abstract: enriched.abstract_by_lang?.[target] || article.abstract,
        source_lang: sourceLang,
      })
    }

    // LLM translate (параллельно title + abstract)
    const titleSrc = enriched.title_by_lang?.[sourceLang] || article.title || ''
    const abstractSrc = enriched.abstract_by_lang?.[sourceLang] || article.abstract || ''

    const t0 = Date.now()
    const [titleRes, absRes] = await Promise.all([
      titleSrc ? callLlmTranslate(titleSrc, target, 'article title').catch(e => null) : Promise.resolve(null),
      abstractSrc ? callLlmTranslate(abstractSrc, target, 'scientific abstract').catch(e => null) : Promise.resolve(null),
    ])
    const tookMs = Date.now() - t0
    const titleTr = titleRes?.text || ''
    const absTr = absRes?.text || ''
    const model = (titleRes || absRes)?.model || 'unknown'
    const provider = (titleRes || absRes)?.provider || 'unknown'

    if (!titleTr && !absTr) {
      return res.status(502).json({ message: 'LLM translation failed (all providers unavailable)' })
    }

    await sequelize.query(
      `INSERT INTO article_translations (articleId, locale, title, abstract, source_lang, model)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), abstract=VALUES(abstract), model=VALUES(model)`,
      { replacements: [articleId, target, titleTr, absTr, sourceLang, `${provider}/${model}`] }
    )

    res.json({
      cached: false,
      locale: target,
      title: titleTr,
      abstract: absTr,
      source_lang: sourceLang,
      took_ms: tookMs,
      model: `${provider}/${model}`,
    })
  } catch (e) {
    console.error('[translate]', e)
    res.status(500).json({ message: 'translate err: ' + (e.message || 'unknown') })
  }
})

// Citation export: GET /:id/cite?format=bibtex|ris|apa|mla|gost
router.get('/:id/cite', optionalAuth, async (req, res) => {
  try {
    const format = String(req.query.format || 'bibtex').toLowerCase()
    if (!CITATION_FORMATS.includes(format)) {
      return res.status(400).json({ message: `Unknown format. Allowed: ${CITATION_FORMATS.join(', ')}` })
    }
    const article = await Article.findByPk(req.params.id, { include: articleIncludes })
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })
    // only approved articles are public; admins/owners see anything
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')
    const isOwner = req.user && article.submittedBy === req.user.id
    if (!isAdmin && !isOwner && article.status !== 'approved') {
      return res.status(404).json({ message: 'Статья не найдена' })
    }
    const data = article.toJSON()
    const fmt = formatCitation(data, format)
    if (!fmt) return res.status(400).json({ message: 'Format unsupported' })

    const filename = `citation-${article.id}.${fmt.ext}`
    const download = String(req.query.download || '').toLowerCase() === '1'
    res.setHeader('Content-Type', fmt.mime)
    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    }
    res.send(fmt.text)
  } catch (err) {
    console.error('cite error:', err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Catalog card PDF: GET /:id/catalog-card
router.get('/:id/catalog-card', optionalAuth, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id, { include: articleIncludes })
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })
    const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')
    const isOwner = req.user && article.submittedBy === req.user.id
    if (!isAdmin && !isOwner && article.status !== 'approved') {
      return res.status(404).json({ message: 'Статья не найдена' })
    }
    const data = article.toJSON()
    // Forward to RAG service which has reportlab ready
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 30000)
    const resp = await ragFetch('/api/rag/catalog-card', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: ac.signal,
    })
    clearTimeout(timer)
    if (!resp.ok) {
      const t = await resp.text()
      return res.status(resp.status).json({ message: 'Catalog card generation failed', upstream: t.slice(0, 300) })
    }
    const buf = Buffer.from(await resp.arrayBuffer())
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="catalog-card-${article.id}.pdf"`)
    res.send(buf)
  } catch (err) {
    console.error('catalog-card error:', err)
    res.status(502).json({ message: 'Ошибка генерации каталожной карточки', error: String(err.message || err) })
  }
})

// Download article — increment downloads counter
router.post('/:id/download', auth, async (req, res) => {
  try {
    if (!canDownload(req.user)) {
      return res.status(403).json({ message: 'Для скачивания необходима подписка Standard или выше' })
    }
    const article = await Article.findByPk(req.params.id)
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })
    await article.increment('downloads')
    res.json({ success: true, downloads: article.downloads + 1 })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Submit article (with optional PDF upload + auto plagiarism check)
router.post('/submit', auth, pdfUpload.single('pdf'), async (req, res) => {
  try {
    const { sanitizeText } = await import('../utils/sanitize.js')
    // multer provides text fields parsed into req.body — including JSON-stringified arrays
    const parseJSON = (v, fallback = null) => {
      if (v == null || v === '') return fallback
      if (typeof v === 'object') return v
      try { return JSON.parse(v) } catch { return fallback }
    }
    const title = sanitizeText(req.body.title)
    const abstract = sanitizeText(req.body.abstract)
    const keywords = parseJSON(req.body.keywords, [])
    const content = parseJSON(req.body.content, [])
    const categoryName = sanitizeText(req.body.categoryName)
    const journalName = sanitizeText(req.body.journalName)
    const submissionNote = sanitizeText(req.body.submissionNote)
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Название статьи обязательно' })
    }
    if (title.length > 500) return res.status(400).json({ message: 'Название слишком длинное (макс. 500)' })
    if (abstract && abstract.length > 10000) return res.status(400).json({ message: 'Аннотация слишком длинная (макс. 10000)' })
    if (submissionNote && submissionNote.length > 5000) return res.status(400).json({ message: 'Примечание слишком длинное (макс. 5000)' })
    if (Array.isArray(content)) {
      for (const block of content) {
        if (block.text && block.text.length > 50000) {
          return res.status(400).json({ message: 'Блок контента слишком длинный (макс. 50000 символов)' })
        }
      }
    }

    // --- Enforce monthly article submission limit based on subscription plan ---
    const maxPerMonth = getMaxArticlesPerMonth(req.user)
    if (maxPerMonth === 0) {
      return res.status(403).json({ message: 'Ваш тариф не позволяет подавать статьи. Оформите подписку.' })
    }
    if (maxPerMonth !== Infinity) {
      const now = new Date()
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      const submittedThisMonth = await Article.count({
        where: {
          submittedBy: req.user.id,
          createdAt: { [Op.gte]: monthStart },
        },
      })
      if (submittedThisMonth >= maxPerMonth) {
        return res.status(429).json({
          message: `Вы достигли лимита подачи статей в этом месяце (${maxPerMonth}). Обновите подписку для увеличения лимита.`,
          limit: maxPerMonth,
          used: submittedThisMonth,
        })
      }
    }

    // Handle optional PDF upload — magic bytes check
    let savedPdfPath = ''
    let plagiarismData = null
    if (req.file && req.file.buffer && req.file.buffer.length > 0) {
      const buf = req.file.buffer
      const isPdf = buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46
      if (!isPdf) {
        return res.status(400).json({ message: 'Файл не PDF (magic bytes mismatch)' })
      }
      if (buf.length > 50 * 1024 * 1024) {
        return res.status(413).json({ message: 'PDF слишком большой (max 50 MB)' })
      }
      // Run plagiarism check in parallel with file save (fire-and-await later)
      const plagPromise = runPlagiarismCheck(buf, req.file.originalname, req.user.id)
      // Save PDF
      await ensureSubmissionDir()
      const safeBase = (req.file.originalname || 'submission.pdf').replace(/[^\w.-]/g, '_').slice(0, 80)
      const rand = crypto.randomBytes(6).toString('hex')
      const fname = `${Date.now()}-${req.user.id}-${rand}-${safeBase}`
      savedPdfPath = path.join(SUBMISSION_UPLOAD_DIR, fname)
      await fs.writeFile(savedPdfPath, buf)
      plagiarismData = await plagPromise
    }

    const article = await sequelize.transaction(async (t) => {
      // Build explainability payload so editors can audit the verdict without
      // re-running the check. Store matched spans + match types + corpus
      // version so an old report stays interpretable after the corpus changes.
      const plagPayload = plagiarismData ? {
        summary: plagiarismData.summary,
        metrics: plagiarismData.metrics || null,
        verdict_rules: plagiarismData.verdict_rules || null,
        formula_version: plagiarismData.formula_version || null,
        corpus_version: plagiarismData.corpus_version || null,
        model_version: plagiarismData.model_version || null,
        cleaning: plagiarismData.cleaning || null,
        sources: (plagiarismData.sources || []).slice(0, 10),
        // Matched spans — only the chunks that were flagged, with offsets for
        // later side-by-side highlighting from the editor UI.
        matched_spans: (plagiarismData.chunks || [])
          .filter(c => c.is_matched)
          .slice(0, 50)
          .map(c => ({
            chunk_index: c.chunk_index,
            section: c.section_heading || '',
            char_start: c.char_start,
            char_end: c.char_end,
            match_type: c.match_type || null,
            chunk_text: (c.chunk_text || '').slice(0, 300),
            source_score: c.top_match?.score ?? null,
            source_title: c.top_match?.title ?? '',
            source_id: c.top_match?.source_id ?? null,
            source_collection: c.top_match?.collection ?? '',
            matched_text: (c.top_match?.matched_text || '').slice(0, 300),
          })),
        timings_ms: plagiarismData.timings_ms,
      } : null

      const art = await Article.create({
        title: title.trim(), abstract, categoryName, journalName,
        submissionNote: submissionNote || '',
        status: 'pending',
        // Stage: once plagiarism check finishes, submission has passed technical
        // processing. Without PDF (metadata-only submission) we stay on 'uploaded'.
        reviewStage: plagiarismData ? 'tech_check_done' : 'uploaded',
        submittedBy: req.user.id,
        submittedByName: req.user.name,
        submissionPdfPath: savedPdfPath || '',
        // Primary numeric score — now token-based total_overlap from metrics.
        plagiarismScore: plagiarismData?.metrics?.total_overlap
          ?? plagiarismData?.summary?.similarity_pct
          ?? null,
        plagiarismVerdict: plagiarismData?.summary?.verdict ?? null,
        plagiarismCheckedAt: plagiarismData ? new Date() : null,
        plagiarismResult: plagPayload,
      }, { transaction: t })

      await saveArticleChildren(art.id, {
        authors: [{ name: req.user.name }],
        keywords,
        content,
      }, t)

      return art
    })

    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'submit', target: `article: ${title}`,
    })

    const full = await Article.findByPk(article.id, { include: articleIncludes })
    res.status(201).json(full)
  } catch (error) {
    console.error('submit error:', error)
    // Best-effort cleanup of uploaded PDF if Article.create rolled back
    if (typeof savedPdfPath !== 'undefined' && savedPdfPath) {
      fs.unlink(savedPdfPath).catch(() => {})
    }
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Moderate article
router.put('/:id/moderate', auth, admin, async (req, res) => {
  try {
    const { status, moderationNote } = req.body
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Статус должен быть approved или rejected' })
    }
    const article = await Article.findByPk(req.params.id)
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })

    await article.update({
      status,
      moderationNote: moderationNote || '',
      moderatedBy: req.user.id,
      moderatedAt: new Date(),
      ...(status === 'approved' ? { publishedAt: new Date() } : {}),
    })

    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: status === 'approved' ? 'approve' : 'reject',
      target: `article: ${article.title}`,
    })

    const full = await Article.findByPk(article.id, { include: articleIncludes })
    res.json(full)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Create article (admin)
const ARTICLE_FIELDS = ['title', 'abstract', 'categoryName', 'journalName', 'journalId', 'doi', 'volume', 'pages', 'issn', 'publishedAt', 'coverImage']
const VALID_ARTICLE_STATUS = ['draft', 'pending', 'approved', 'rejected']
router.post('/', auth, admin, async (req, res) => {
  try {
    const { sanitizeText } = await import('../utils/sanitize.js')
    const title = sanitizeText(req.body.title)
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Название статьи обязательно' })
    }

    const SANITIZE_FIELDS = ['title', 'abstract', 'categoryName', 'journalName']
    const article = await sequelize.transaction(async (t) => {
      // Уважаем выбранный в форме статус (раньше всегда форсился 'approved' →
      // любая новая статья сразу публиковалась). По умолчанию — approved.
      const payload = { status: VALID_ARTICLE_STATUS.includes(req.body.status) ? req.body.status : 'approved' }
      for (const key of ARTICLE_FIELDS) {
        if (req.body[key] === undefined) continue
        payload[key] = SANITIZE_FIELDS.includes(key) ? sanitizeText(req.body[key]) : req.body[key]
      }
      // Map nested metrics
      if (req.body.metrics) {
        const m = req.body.metrics
        if (m.citations !== undefined) payload.metricsCitations = m.citations
        if (m.crossref !== undefined) payload.metricsCrossref = m.crossref
        if (m.scopus !== undefined) payload.metricsScopus = m.scopus
        if (m.googleScholar !== undefined) payload.metricsGoogleScholar = m.googleScholar
      }

      const art = await Article.create(payload, { transaction: t })
      await saveArticleChildren(art.id, req.body, t)
      return art
    })

    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'create', target: `article: ${article.title}`,
    })

    const full = await Article.findByPk(article.id, { include: articleIncludes })
    res.status(201).json(full)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Update article (admin)
router.put('/:id', auth, admin, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id)
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })

    await sequelize.transaction(async (t) => {
      const { sanitizeText } = await import('../utils/sanitize.js')
      const SANITIZE_KEYS = ['title', 'abstract', 'categoryName', 'journalName']
      const update = {}
      const {
        title, abstract, categoryName, journalId, journalName,
        doi, volume, pages: articlePages, issn, publishedAt, coverImage, status,
      } = req.body
      const fields = { title, abstract, categoryName, journalId, journalName, doi, volume, pages: articlePages, issn, publishedAt, coverImage, status }
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined) continue
        update[k] = SANITIZE_KEYS.includes(k) ? sanitizeText(v) : v
      }
      if (req.body.metrics) {
        const m = req.body.metrics
        if (m.citations !== undefined) update.metricsCitations = m.citations
        if (m.crossref !== undefined) update.metricsCrossref = m.crossref
        if (m.scopus !== undefined) update.metricsScopus = m.scopus
        if (m.googleScholar !== undefined) update.metricsGoogleScholar = m.googleScholar
      }

      await article.update(update, { transaction: t })
      await saveArticleChildren(article.id, req.body, t)
    })

    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'update', target: `article: ${article.title}`,
    })

    const full = await Article.findByPk(article.id, { include: articleIncludes })
    res.json(full)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Delete article
router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id)
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })
    await article.destroy()
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'delete', target: `article: ${article.title}`,
    })
    res.json({ message: 'Статья удалена' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// PDF proxy for external URLs (unilibrary, etc) — serves through our domain for iframe/CORS
router.get('/:id/pdf-proxy', optionalAuth, async (req, res) => {
  try {
    // Тир-гейт: полный PDF = full-text, доступен только подписке (иначе утечка мимо content=[])
    if (!canReadFullText(req.user)) {
      return res.status(403).json({ message: 'Полный текст доступен по подписке', locked: true })
    }
    const article = await Article.findByPk(req.params.id, { attributes: ['id', 'pdfUrl'] })
    if (!article || !article.pdfUrl) return res.status(404).json({ message: 'PDF не найден' })

    const pdfUrl = article.pdfUrl
    // Only proxy external URLs
    if (!pdfUrl.startsWith('http')) {
      return res.redirect(pdfUrl)
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 30000)
    try {
      const resp = await fetch(pdfUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      })
      if (!resp.ok) return res.status(502).json({ message: 'PDF недоступен' })

      res.set('Content-Type', 'application/pdf')
      res.set('Content-Disposition', `inline; filename="article-${article.id}.pdf"`)
      res.set('Cache-Control', 'public, max-age=86400')

      const reader = resp.body.getReader()
      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          res.write(value)
        }
        res.end()
      }
      await pump()
    } finally {
      clearTimeout(timeout)
    }
  } catch (error) {
    if (error.name === 'AbortError') return res.status(504).json({ message: 'Таймаут загрузки PDF' })
    console.error('PDF proxy error:', error.message)
    res.status(500).json({ message: 'Ошибка загрузки PDF' })
  }
})

// Submission PDF download — owner + admin only.
// PDFs are stored outside the /uploads static path (SUBMISSION_UPLOAD_DIR), so they
// are not reachable via express.static. This is the ONLY route that serves them.
router.get('/:id/submission-pdf', auth, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id, {
      attributes: ['id', 'submittedBy', 'submissionPdfPath', 'title', 'status'],
    })
    if (!article) return res.status(404).json({ message: 'Статья не найдена' })

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin'
    const isOwner = article.submittedBy === req.user.id
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'Нет доступа к файлу рукописи' })
    }
    const p = article.submissionPdfPath
    if (!p) return res.status(404).json({ message: 'Файл рукописи не найден' })

    // Path containment: resolve absolute, refuse if outside SUBMISSION_UPLOAD_DIR.
    const resolved = path.resolve(p)
    const base = path.resolve(SUBMISSION_UPLOAD_DIR)
    if (!resolved.startsWith(base + path.sep) && resolved !== base) {
      return res.status(400).json({ message: 'Некорректный путь к файлу' })
    }

    try { await fs.access(resolved) }
    catch { return res.status(404).json({ message: 'Файл отсутствует на сервере' }) }

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `inline; filename="submission-${article.id}.pdf"`,
    )
    res.setHeader('Cache-Control', 'private, no-store')
    const buf = await fs.readFile(resolved)
    res.send(buf)
  } catch (err) {
    console.error('submission-pdf error:', err)
    res.status(500).json({ message: 'Ошибка загрузки файла' })
  }
})

export default router
