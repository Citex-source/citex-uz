import 'dotenv/config'

// Validate required environment variables
const REQUIRED_ENV = ['JWT_SECRET', 'DB_NAME', 'DB_USER', 'DB_PASS', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`FATAL: ${key} is not set. Exiting.`)
    process.exit(1)
  }
}

import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import { fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
import connectDB from './config/db.js'
import './models/index.js'

import authRoutes from './routes/auth.js'
import { auth, admin } from './middleware/auth.js'
import articlesRoutes from './routes/articles.js'
import { renderArticleHtml } from './utils/articleMetaSSR.js'
import journalsRoutes from './routes/journals.js'
import authorsRoutes from './routes/authors.js'
import categoriesRoutes from './routes/categories.js'
import subscriptionsRoutes from './routes/subscriptions.js'
import usersRoutes from './routes/users.js'
import pagesRoutes from './routes/pages.js'
import statsRoutes from './routes/stats.js'
import logsRoutes from './routes/logs.js'
import searchRoutes from './routes/search.js'
import settingsRoutes from './routes/settings.js'
import uploadRoutes from './routes/upload.js'
import externalRoutes from './routes/external.js'
import organizationsRoutes from './routes/organizations.js'
import blogRoutes from './routes/blog.js'
import ragRoutes from './routes/rag.js'
import scholarlyRoutes from './routes/scholarly.js'
import chatsRoutes from './routes/chats.js'
import paymeRoutes from './routes/payme.js'
import cryptomusRoutes from './routes/cryptomus.js'
import clickRoutes from './routes/click.js'
import subscribersRoutes from './routes/subscribers.js'
import ticketsRoutes from './routes/tickets.js'
import sitemapRoutes from './routes/sitemap.js'
import alertsRoutes from './routes/alerts.js'
import usageRoutes from './routes/usage.js'
import consentRoutes from './routes/consent.js'
import geoRoutes from './routes/geo.js'
import plategaRoutes from './routes/platega.js'
import { searchCache } from './middleware/searchCache.js'
import Redis from 'ioredis'
import nodeCluster from 'node:cluster'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
app.disable("etag")
app.set('trust proxy', 1)
app.disable('x-powered-by')

// ─── Security headers (helmet-like, no extra dep) ────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // Allow same-origin framing for PDF viewer, block external framing
  res.setHeader('X-Frame-Options', 'SAMEORIGIN')
  res.setHeader('X-XSS-Protection', '1; mode=block')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; font-src 'self' https:; connect-src 'self' https://inlibrary.sbs https://www.inlibrary.sbs; frame-src 'self' blob: https://checkout.paycom.uz https://payme.uz https://test.paycom.uz; object-src 'self' blob:")
  next()
})

// ─── CORS — whitelist only ────────────────────────────────────────────────────
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  : ['http://localhost:5173', 'http://localhost:3000']

app.use(cors({
  origin: (origin, cb) => {
    // allow server-to-server / same-origin (no origin header)
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true)
    cb(new Error('CORS: origin not allowed'))
  },
  credentials: true,
  maxAge: 86400,
}))

// ─── Primary flag — cron cleanups запускаем только на одном раннере ───────────
// standalone (нет node:cluster) → true; под node:cluster → только worker #1.
const IS_PRIMARY = !nodeCluster.isWorker || nodeCluster.worker?.id === 1

// ─── Redis (shared rate-limit store across pm2 cluster workers) ───────────────
const redis = new Redis({
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT || 6379),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  lazyConnect: false,
})
let redisHealthy = false
redis.on('ready', () => { redisHealthy = true; console.log('[redis] connected') })
redis.on('error', (e) => { if (redisHealthy) console.error('[redis] error:', e.message); redisHealthy = false })

// ─── Rate limiter: Redis-backed (cluster-safe), in-memory fallback if Redis down ─
let _rlSeq = 0
function createRateLimiter(windowMs, max, message, { perUser = false } = {}) {
  const bucket = ++_rlSeq   // уникальный namespace на каждый лимитер
  // In-memory fallback (используется только если Redis недоступен)
  const attempts = new Map()
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - windowMs
    for (const [key, entry] of attempts) {
      if (entry.start < cutoff) attempts.delete(key)
    }
  }, windowMs * 2)
  cleanupInterval.unref?.()

  const memoryOver = (key) => {
    const now = Date.now()
    const entry = attempts.get(key)
    if (entry && now - entry.start > windowMs) attempts.delete(key)
    const current = attempts.get(key)
    if (!current) { attempts.set(key, { count: 1, start: now }); return false }
    current.count++
    return current.count > max
  }

  return async (req, res, next) => {
    const id = (perUser && req.user?.id) ? `u:${req.user.id}` : (req.ip || req.socket?.remoteAddress || 'unknown')
    if (redisHealthy) {
      try {
        const rkey = `rl:${bucket}:${id}`
        const count = await redis.incr(rkey)
        if (count === 1) await redis.pexpire(rkey, windowMs)
        if (count > max) return res.status(429).json({ message })
        return next()
      } catch { /* Redis сбойнул на запросе — падаем в память */ }
    }
    if (memoryOver(id)) return res.status(429).json({ message })
    next()
  }
}

const authRateLimit = createRateLimiter(15 * 60 * 1000, 20, 'Слишком много попыток. Повторите через 15 минут.')
const apiRateLimit = createRateLimiter(60 * 1000, 120, 'Слишком много запросов. Повторите через минуту.')
const searchRateLimit = createRateLimiter(60 * 1000, 20, 'Слишком много поисковых запросов. Повторите через минуту.')
const ragRateLimit = createRateLimiter(60 * 1000, 15, 'Слишком много запросов к AI. Повторите через минуту.', { perUser: true })

// ─── Simple page view logging ────────────────────────────────────────────────
app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.includes('.')) return next()
  const log = `${new Date().toISOString()} | ${req.ip} | ${req.method} | ${req.path} | ${req.get('user-agent')?.slice(0,80)}\n`
  fs.appendFile('/root/lend/inlibrary/logs/pageviews.log', log, () => {})
  next()
})

// ─── Body / logging ───────────────────────────────────────────────────────────
// Custom morgan token that masks sensitive query params (tokens, keys, emails)
// so access logs don't become credential dumps.
morgan.token('url-safe', (req) => {
  try {
    const [path, qs] = (req.originalUrl || req.url || '').split('?')
    if (!qs) return path
    const masked = qs.replace(/(\b(?:token|api_?key|secret|password|access_?token|refresh_?token|session)=)[^&]+/gi, '$1[REDACTED]')
    return `${path}?${masked}`
  } catch {
    return req.url
  }
})
const morganFormat = process.env.NODE_ENV === 'production'
  ? ':remote-addr - ":method :url-safe HTTP/:http-version" :status :res[content-length] - :response-time ms'
  : ':method :url-safe :status :response-time ms - :res[content-length]'
app.use(morgan(morganFormat))
app.use(express.json({ limit: '2mb' }))
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// /pdf/journals/{jid}/articles/{aid}/{filename} — PDF files from inlibrary storage
app.use('/pdf/journals', (req, res) => {
  const match = req.url.match(/^\/(\d+)\/articles\/(\d+)\/(.+)$/)
  if (!match) return res.status(404).send('Not found')

  const [, journalId, articleId, rawFilename] = match
  const filename = path.basename(rawFilename)
  if (!filename || filename.startsWith('.')) return res.status(400).send('Bad request')

  const candidates = [
    path.join('/www/wwwroot/files/inlibrary/journals', journalId, 'articles', articleId, filename),
    path.join('/www/wwwroot/files/inlibrary/journals', journalId, articleId, filename),
  ]

  function tryNext(i) {
    if (i >= candidates.length) return res.status(404).send('Not found')
    res.sendFile(candidates[i], (err) => { if (err) tryNext(i + 1) })
  }
  tryNext(0)
})

// /files/journals/{folderId}/articles/{articleId}/{filename}
// Tries multiple paths to match flat and nested folder structures
app.use('/files/journals', (req, res) => {
  const match = req.url.match(/^\/(\d+)\/articles\/(\d+)\/(.+)$/)
  if (!match) return res.status(404).send('Not found')

  const [, folderId, articleId, rawFilename] = match
  const filename = path.basename(rawFilename)
  if (!filename || filename.startsWith('.')) return res.status(400).send('Bad request')
  const base = path.join(__dirname, '../../files/journals_1-10')
  const candidates = [
    path.join(base, folderId, articleId, filename),           // 1/{articleId}/file
    path.join(base, folderId, 'articles', articleId, filename), // 2/articles/{articleId}/file
    path.join(base, folderId, filename),                       // flat: {folderId}/file
    path.join('/www/wwwroot/files/inlibrary/journals', folderId, 'articles', articleId, filename),
  ]

  function tryNext(i) {
    if (i >= candidates.length) return res.status(404).send('Not found')
    res.sendFile(candidates[i], (err) => { if (err) tryNext(i + 1) })
  }
  tryNext(0)
})

// ─── Global API rate limit ────────────────────────────────────────────────────
app.use('/api', apiRateLimit)

// ─── Routes ───────────────────────────────────────────────────────────────────
// /api/auth/me (и refresh) дёргаются при КАЖДОЙ загрузке страницы для восстановления
// сессии → строгий authRateLimit (20/15мин) их не должен резать, иначе на общих IP
// (универ/офис) юзеров выбрасывает на /login по 429. Строгий лимит — только на
// credential-эндпоинты (login/register/forgot/reset), session-check — мягкий apiRateLimit.
app.use('/api/auth', (req, res, next) => {
  if ((req.path === '/me' || req.path === '/refresh') && (req.method === 'GET' || req.method === 'POST')) {
    return apiRateLimit(req, res, next)
  }
  return authRateLimit(req, res, next)
}, authRoutes)
app.use('/api/articles', searchCache(), articlesRoutes)
app.use('/api/journals', searchCache(), journalsRoutes)
app.use('/api/authors', searchCache(), authorsRoutes)
app.use('/api/categories', searchCache(10 * 60 * 1000), categoriesRoutes) // кеш 10 мин — редко меняется
app.use('/api/subscriptions', subscriptionsRoutes)
app.use('/api/users', usersRoutes)
app.use('/api/pages', searchCache(10 * 60 * 1000), pagesRoutes)
app.use('/api/stats', statsRoutes)
app.use('/api/logs', logsRoutes)
app.use('/api/search', searchRateLimit, searchCache(), searchRoutes)
app.use('/api/settings', searchCache(10 * 60 * 1000), settingsRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api/external', searchRateLimit, searchCache(3 * 60 * 1000), externalRoutes) // кеш 3 мин — внешние API
app.use('/api/organizations', searchCache(), organizationsRoutes)
app.use('/api/blog', searchCache(), blogRoutes)
app.use('/api/rag', ragRateLimit, ragRoutes)
app.use('/api/scholarly', scholarlyRoutes)
app.use('/api/chats', ragRateLimit, chatsRoutes)
app.use('/api/payme', paymeRoutes)
app.use('/api/cryptomus', cryptomusRoutes)
app.use('/api/platega', plategaRoutes)
app.use('/api/click', clickRoutes)
app.use('/api/subscribers', subscribersRoutes)
app.use('/api/tickets', ticketsRoutes)
app.use('/api/alerts', alertsRoutes)
app.use('/api/usage', usageRoutes)
app.use('/api/consent', consentRoutes)
app.use('/api/geo', geoRoutes)

// Sitemap (root level, not under /api/)
app.use(sitemapRoutes)

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

// SSR meta for /articles/:id (Google Scholar / Dublin Core / OG / Twitter)
// nginx проксирует сюда только /articles/{numeric_id}; всё остальное —
// статический index.html для SPA. Express 5 не поддерживает regex constraint
// в pattern, поэтому проверка id внутри handler'а.
app.get('/articles/:id', (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next()
  return renderArticleHtml(req, res, next)
})

// Page view stats (admin)
app.get('/api/stats/pageviews', authRateLimit, auth, admin, async (req, res) => {
  try {
    const data = fs.readFileSync('/root/lend/inlibrary/logs/pageviews.log', 'utf-8').split('\n').filter(Boolean)
    const total = data.length
    const today = data.filter(l => l.startsWith(new Date().toISOString().split('T')[0])).length
    const paths = {}
    data.slice(-1000).forEach(l => { const p = l.split(' | ')[3]; if (p) paths[p] = (paths[p]||0)+1 })
    const topPages = Object.entries(paths).sort((a,b) => b[1]-a[1]).slice(0,10)
    res.json({ total, today, topPages })
  } catch { res.json({ total: 0, today: 0, topPages: [] }) }
})

// ─── SPA fallback ────────────────────────────────────────────────────────────
const distPath = path.resolve(__dirname, '..', 'dist')
app.use(express.static(distPath))
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next()
  res.sendFile(path.join(distPath, 'index.html'))
})

// ─── Global error handler ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err.stack || err.message)
  const status = err.status || err.statusCode || 500
  const message =
    process.env.NODE_ENV === 'production' && status >= 500
      ? 'Внутренняя ошибка сервера'
      : err.message
  res.status(status).json({ message })
})

const PORT = process.env.PORT || 5000

// Бинд порта СРАЗУ — /api/health (без БД) отвечает не дожидаясь connectDB.
// Иначе рестарт = 3-4 мин даунтайма пока идёт инициализация БД по всем воркерам.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Server running on http://127.0.0.1:${PORT}`)
})

connectDB().then(async () => {
  console.log('[boot] DB ready — фоновые джобы запущены')

  // Cron: каждый час проверяем истекшие подписки и старые pending заказы
  async function cleanupSubscriptions() {
    try {
      const { default: Subscription } = await import('./models/Subscription.js')
      const { default: PaymeTransaction } = await import('./models/PaymeTransaction.js')
      const { default: User } = await import('./models/User.js')
      const { Op } = await import('sequelize')

      // 1. Истекшие подписки: endDate < now && status = 'active'
      const { sequelize } = await import('./config/db.js')
      const expired = await Subscription.findAll({
        where: { status: 'active', endDate: { [Op.lt]: new Date() } },
      })
      let expiredCount = 0
      for (const sub of expired) {
        await sequelize.transaction(async (t) => {
          // Lock the row and re-check status to avoid conflicts with concurrent renewals
          const locked = await Subscription.findOne({
            where: { id: sub.id, status: 'active' },
            lock: t.LOCK.UPDATE,
            transaction: t,
          })
          if (!locked) return // already renewed or deactivated by another process

          await locked.update({ status: 'expired' }, { transaction: t })
          // Если у пользователя нет других активных подписок — сбрасываем
          const otherActive = await Subscription.findOne({
            where: { userId: locked.userId, status: 'active', id: { [Op.ne]: locked.id } },
            transaction: t,
          })
          if (!otherActive) {
            await User.update(
              { subscriptionPlan: 'none', subscriptionStatus: 'expired', subscriptionExpiresAt: null },
              { where: { id: locked.userId }, transaction: t }
            )
          }
          expiredCount++
        })
      }
      if (expiredCount > 0) console.log(`[Cron] Expired ${expiredCount} subscriptions`)

      // 2. Старые pending Payme заказы (state=0, старше 24 часов)
      const deleted = await PaymeTransaction.destroy({
        where: {
          state: 0,
          paymeId: null,
          createdAt: { [Op.lt]: new Date(Date.now() - 86400000) },
        },
      })
      if (deleted > 0) console.log(`[Cron] Cleaned up ${deleted} stale pending orders`)
    } catch (err) {
      console.error('[Cron] Subscription cleanup error:', err.message)
    }
  }

  // Запускаем сразу при старте и потом каждый час — ТОЛЬКО на primary воркере кластера
  if (IS_PRIMARY) {
    cleanupSubscriptions()
    setInterval(cleanupSubscriptions, 3600000)
  }

  // Retention cleanup — delete old submission PDFs from disk.
  // Keeps the DB record for audit trail, just nulls the path. Reason: GDPR
  // hygiene + disk space; most users never look at their old submissions.
  // Free tier: 30 days. Paid: 1 year.
  const RETENTION_DAYS_FREE = 30
  const RETENTION_DAYS_PAID = 365
  async function cleanupSubmissionPdfs() {
    try {
      const { default: Article } = await import('./models/Article.js')
      const { default: User } = await import('./models/User.js')
      const fs = await import('fs/promises')
      const { Op: _Op } = await import('sequelize')

      const freeCutoff = new Date(Date.now() - RETENTION_DAYS_FREE * 86400000)
      const paidCutoff = new Date(Date.now() - RETENTION_DAYS_PAID * 86400000)

      const candidates = await Article.findAll({
        where: {
          submissionPdfPath: { [_Op.ne]: '' },
          createdAt: { [_Op.lt]: freeCutoff },
        },
        attributes: ['id', 'submittedBy', 'submissionPdfPath', 'createdAt'],
        limit: 500,
      })
      if (!candidates.length) return

      let deleted = 0
      for (const art of candidates) {
        // Determine tier at delete time — paid users get 365d grace.
        const user = art.submittedBy ? await User.findByPk(art.submittedBy, { attributes: ['subscriptionPlan'] }) : null
        const isPaid = user && user.subscriptionPlan && user.subscriptionPlan !== 'none'
        const cutoff = isPaid ? paidCutoff : freeCutoff
        if (art.createdAt >= cutoff) continue

        try {
          await fs.unlink(art.submissionPdfPath)
        } catch { /* already gone is fine */ }
        await art.update({ submissionPdfPath: '' })
        deleted++
      }
      if (deleted > 0) console.log(`[Cron] PDF retention: deleted ${deleted} old submission files`)
    } catch (err) {
      console.error('[Cron] PDF retention error:', err.message)
    }
  }
  // First pass 5 min after boot, then every 6 h — ТОЛЬКО на primary воркере кластера
  if (IS_PRIMARY) {
    setTimeout(cleanupSubmissionPdfs, 5 * 60 * 1000)
    setInterval(cleanupSubmissionPdfs, 6 * 3600 * 1000)
  }
})
