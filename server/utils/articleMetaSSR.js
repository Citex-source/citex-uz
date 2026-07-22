/**
 * SSR meta-injection для /articles/:id на inlibrary.sbs — Google Scholar
 * (citation_*) + Dublin Core (DC.*) + Open Graph + Twitter Card.
 *
 * Pattern взят с inlibrary.uz (OJS) — тот же набор тегов, та же логика.
 *
 * Стратегия:
 *   - Express handler читает /var/www/inlibrary.sbs/index.html (cached в RAM)
 *   - Подставляет в <head> блок meta-тегов с реальными данными статьи
 *   - Возвращает HTML — nginx эту location проксирует на Express
 *
 * Для пользователей с JS поведение не меняется — SPA дальше сама рендерит.
 * Бот видит готовые meta-теги в initial response.
 */
import fs from 'node:fs'
import Article from '../models/Article.js'
import { articleIncludes } from './articleHelpers.js'
import { enrichArticleWithLanguages } from './multilingual.js'

const BASE_URL = "https://citex.uz"
const INDEX_HTML_PATH = '/var/www/inlibrary.sbs/index.html'

let _cachedTemplate = null
let _cachedTemplateMtime = 0

function loadTemplate() {
  try {
    const stat = fs.statSync(INDEX_HTML_PATH)
    const mtime = stat.mtimeMs
    if (!_cachedTemplate || mtime !== _cachedTemplateMtime) {
      _cachedTemplate = fs.readFileSync(INDEX_HTML_PATH, 'utf-8')
      _cachedTemplateMtime = mtime
    }
    return _cachedTemplate
  } catch (e) {
    return null
  }
}

function esc(s) {
  if (s === null || s === undefined) return ''
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function buildScholarTags(article) {
  const tags = []
  const title = (article.title_by_lang?.[article.language_primary]) || article.title || ''
  const abstract = (article.abstract_by_lang?.[article.language_primary]) || article.abstract || ''
  const lang = article.language_primary || 'ru'
  const xmlLang = lang === 'uz' ? 'uz' : (lang === 'en' ? 'en' : 'ru')

  const date = article.publishedAt
    ? new Date(article.publishedAt).toISOString().slice(0, 10)
    : null
  const year = date ? date.slice(0, 4) : null

  const authors = (article.authors || article.ArticleAuthors || []).map(a =>
    typeof a === 'string' ? a : (a.name || a.fullName || '')
  ).filter(Boolean)

  const journal = article.journalName || article.journal || ''
  const issn = article.issn || ''
  const volume = article.volume || ''
  const pages = article.pages || ''
  const doi = article.doi || ''
  const url = `${BASE_URL}/articles/${article.id}`
  const pdfUrl = article.pdfUrl
    ? (article.pdfUrl.startsWith('http') ? article.pdfUrl : `${BASE_URL}${article.pdfUrl}`)
    : ''
  const keywords = (article.keywords || article.ArticleKeywords || []).map(k =>
    typeof k === 'string' ? k : (k.keyword || k.name || '')
  ).filter(Boolean)
  const categoryName = article.categoryName || ''

  // ── Google Scholar (Highwire Press) ────────────────────────────────────
  if (title) tags.push(`<meta name="citation_title" content="${esc(title)}"/>`)
  for (const a of authors) {
    tags.push(`<meta name="citation_author" content="${esc(a)}"/>`)
  }
  if (journal) tags.push(`<meta name="citation_journal_title" content="${esc(journal)}"/>`)
  if (issn)    tags.push(`<meta name="citation_issn" content="${esc(issn)}"/>`)
  if (volume)  tags.push(`<meta name="citation_volume" content="${esc(volume)}"/>`)
  if (article.issue) tags.push(`<meta name="citation_issue" content="${esc(article.issue)}"/>`)
  if (date)    tags.push(`<meta name="citation_publication_date" content="${esc(date)}"/>`)
  if (year)    tags.push(`<meta name="citation_year" content="${esc(year)}"/>`)
  if (lang)    tags.push(`<meta name="citation_language" content="${esc(lang === 'uz' ? 'uz' : (lang === 'en' ? 'en' : 'ru'))}"/>`)
  if (doi)     tags.push(`<meta name="citation_doi" content="${esc(doi)}"/>`)
  if (pages) {
    const [first, last] = String(pages).split(/[-–—]/).map(s => s.trim())
    if (first) tags.push(`<meta name="citation_firstpage" content="${esc(first)}"/>`)
    if (last)  tags.push(`<meta name="citation_lastpage" content="${esc(last)}"/>`)
  }
  tags.push(`<meta name="citation_abstract_html_url" content="${esc(url)}"/>`)
  if (pdfUrl) tags.push(`<meta name="citation_pdf_url" content="${esc(pdfUrl)}"/>`)
  if (abstract) {
    tags.push(`<meta name="citation_abstract" xml:lang="${esc(xmlLang)}" content="${esc(abstract.slice(0, 2000))}"/>`)
  }
  for (const kw of keywords.slice(0, 30)) {
    tags.push(`<meta name="citation_keywords" xml:lang="${esc(xmlLang)}" content="${esc(kw)}"/>`)
  }

  // ── Dublin Core ────────────────────────────────────────────────────────
  tags.push(`<link rel="schema.DC" href="http://purl.org/dc/elements/1.1/"/>`)
  if (title) tags.push(`<meta name="DC.Title" content="${esc(title)}"/>`)
  for (const a of authors) {
    tags.push(`<meta name="DC.Creator.PersonalName" content="${esc(a)}"/>`)
  }
  if (date) tags.push(`<meta name="DC.Date.issued" scheme="ISO8601" content="${esc(date)}"/>`)
  if (article.createdAt) {
    tags.push(`<meta name="DC.Date.created" scheme="ISO8601" content="${esc(new Date(article.createdAt).toISOString().slice(0,10))}"/>`)
  }
  if (article.updatedAt) {
    tags.push(`<meta name="DC.Date.modified" scheme="ISO8601" content="${esc(new Date(article.updatedAt).toISOString().slice(0,10))}"/>`)
  }
  if (abstract) {
    tags.push(`<meta name="DC.Description" xml:lang="${esc(xmlLang)}" content="${esc(abstract.slice(0, 2000))}"/>`)
  }
  tags.push(`<meta name="DC.Format" scheme="IMT" content="application/pdf"/>`)
  tags.push(`<meta name="DC.Identifier" content="${esc(article.id)}"/>`)
  tags.push(`<meta name="DC.Identifier.URI" content="${esc(url)}"/>`)
  if (doi) tags.push(`<meta name="DC.Identifier.DOI" content="${esc(doi)}"/>`)
  if (pages) tags.push(`<meta name="DC.Identifier.pageNumber" content="${esc(pages)}"/>`)
  if (lang) tags.push(`<meta name="DC.Language" scheme="ISO639-1" content="${esc(lang === 'uz' ? 'uz' : (lang === 'en' ? 'en' : 'ru'))}"/>`)
  if (journal) tags.push(`<meta name="DC.Source" content="${esc(journal)}"/>`)
  if (issn) tags.push(`<meta name="DC.Source.ISSN" content="${esc(issn)}"/>`)
  if (volume) tags.push(`<meta name="DC.Source.Volume" content="${esc(volume)}"/>`)
  if (article.issue) tags.push(`<meta name="DC.Source.Issue" content="${esc(article.issue)}"/>`)
  for (const kw of keywords.slice(0, 30)) {
    tags.push(`<meta name="DC.Subject" xml:lang="${esc(xmlLang)}" content="${esc(kw)}"/>`)
  }
  if (categoryName) {
    tags.push(`<meta name="DC.Type.articleType" content="${esc(categoryName)}"/>`)
  }
  tags.push(`<meta name="DC.Type" content="Text.Serial.Journal"/>`)

  // ── hreflang (мультиязычные альтернативы) ──────────────────────────────
  // SPA: ?lang=<code> переключает рендер; для не-обнаруженных языков — пропускаем.
  const detectedLangs = new Set(article.languages_detected || [])
  if (lang) detectedLangs.add(lang)
  for (const l of detectedLangs) {
    const code = l === 'uz' ? 'uz' : (l === 'en' ? 'en' : 'ru')
    tags.push(`<link rel="alternate" hreflang="${code}" href="${esc(url)}?lang=${code}"/>`)
  }
  tags.push(`<link rel="alternate" hreflang="x-default" href="${esc(url)}"/>`)

  // ── Open Graph / Twitter Card ─────────────────────────────────────────
  const ogLocale = xmlLang === 'uz' ? 'uz_UZ' : (xmlLang === 'en' ? 'en_US' : 'ru_RU')
  tags.push(`<meta property="og:type" content="article"/>`)
  tags.push(`<meta property="og:site_name" content="Citex"/>`)
  if (title) tags.push(`<meta property="og:title" content="${esc(title)}"/>`)
  if (abstract) tags.push(`<meta property="og:description" content="${esc(abstract.slice(0, 300))}"/>`)
  tags.push(`<meta property="og:url" content="${esc(url)}"/>`)
  tags.push(`<meta property="og:locale" content="${ogLocale}"/>`)
  for (const l of (article.languages_detected || [])) {
    const oloc = l === 'uz' ? 'uz_UZ' : (l === 'en' ? 'en_US' : 'ru_RU')
    if (oloc !== ogLocale) {
      tags.push(`<meta property="og:locale:alternate" content="${oloc}"/>`)
    }
  }
  if (date) tags.push(`<meta property="article:published_time" content="${esc(date)}"/>`)
  if (article.updatedAt) {
    tags.push(`<meta property="article:modified_time" content="${esc(new Date(article.updatedAt).toISOString().slice(0,10))}"/>`)
  }
  for (const a of authors) tags.push(`<meta property="article:author" content="${esc(a)}"/>`)
  for (const kw of keywords.slice(0, 30)) {
    tags.push(`<meta property="article:tag" content="${esc(kw)}"/>`)
  }
  if (article.coverImage) {
    const img = article.coverImage.startsWith('http')
      ? article.coverImage
      : `${BASE_URL}${article.coverImage}`
    tags.push(`<meta property="og:image" content="${esc(img)}"/>`)
    tags.push(`<meta name="twitter:image" content="${esc(img)}"/>`)
  }
  tags.push(`<meta name="twitter:card" content="summary_large_image"/>`)
  if (title) tags.push(`<meta name="twitter:title" content="${esc(title)}"/>`)
  if (abstract) tags.push(`<meta name="twitter:description" content="${esc(abstract.slice(0, 200))}"/>`)
  tags.push(`<meta name="twitter:url" content="${esc(url)}"/>`)

  return {
    metaBlock: tags.join('\n  '),
    pageTitle: title || 'InLibrary',
    pageDescription: (abstract || '').slice(0, 200),
    canonicalUrl: url,
    htmlLang: xmlLang,
  }
}

export async function renderArticleHtml(req, res, next) {
  const articleId = parseInt(req.params.id, 10)
  if (!articleId) return next()
  const template = loadTemplate()
  if (!template) return next()

  try {
    const article = await Article.findByPk(articleId, { include: articleIncludes })
    if (!article || article.status !== 'approved') return next()

    const doc = article.toJSON()
    const enriched = enrichArticleWithLanguages(doc)
    const { metaBlock, pageTitle, pageDescription, canonicalUrl, htmlLang } = buildScholarTags(enriched)

    let html = template
    // Подменяем <title>
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(pageTitle)}</title>`)
    // Подменяем дефолтный meta description
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${esc(pageDescription)}"/>`
    )
    // <html lang="..."> на правильный язык
    html = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${esc(htmlLang)}"`)
    // <link rel="canonical">
    if (!/rel="canonical"/.test(html)) {
      html = html.replace('</head>', `  <link rel="canonical" href="${esc(canonicalUrl)}"/>\n</head>`)
    }
    // Inject Scholar/DC/OG блок перед </head>
    html = html.replace('</head>', `  ${metaBlock}\n</head>`)

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.send(html)
  } catch (e) {
    console.error('[articleMetaSSR]', e)
    next()
  }
}
