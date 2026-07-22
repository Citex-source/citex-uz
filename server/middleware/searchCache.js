/**
 * In-memory кеш для поисковых запросов.
 * Одинаковые GET-запросы за TTL возвращают кешированный ответ,
 * не дёргая MongoDB / внешние API.
 */

import Redis from 'ioredis'

const cache = new Map()
const MAX_ENTRIES = 500
const DEFAULT_TTL = 5 * 60 * 1000 // 5 минут

// ─── Кросс-воркерная инвалидация ────────────────────────────────────────────
// cluster.js форкает ~4 воркера, у каждого свой in-memory Map. Локальный
// invalidateCache() сбрасывал кэш только одного воркера → остальные отдавали
// устаревшие данные до TTL ("настройки/страницы не сохранились"). Через Redis
// pub/sub рассылаем паттерн всем воркерам, каждый чистит свой Map.
const INVALIDATE_CHANNEL = 'searchcache:invalidate'
let pub = null
try {
  const opts = {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    enableOfflineQueue: false,
    lazyConnect: false,
  }
  pub = new Redis(opts)
  pub.on('error', e => console.warn('[searchCache] redis pub err:', e.message.slice(0, 80)))
  const sub = new Redis(opts)
  sub.on('error', e => console.warn('[searchCache] redis sub err:', e.message.slice(0, 80)))
  sub.subscribe(INVALIDATE_CHANNEL).catch(() => {})
  sub.on('message', (_ch, pattern) => { localInvalidate(pattern) })
} catch (e) {
  console.warn('[searchCache] redis pub/sub init failed (per-worker only):', e.message?.slice(0, 80))
}

function localInvalidate(pattern) {
  for (const key of cache.keys()) {
    if (key.includes(pattern)) cache.delete(key)
  }
}

function cleanup() {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (now - entry.time > entry.ttl) cache.delete(key)
  }
  // Если всё ещё слишком много — удалить самые старые
  if (cache.size > MAX_ENTRIES) {
    const sorted = [...cache.entries()].sort((a, b) => a[1].time - b[1].time)
    const toDelete = sorted.slice(0, cache.size - MAX_ENTRIES)
    for (const [key] of toDelete) cache.delete(key)
  }
}

setInterval(cleanup, 60 * 1000)

export function searchCache(ttlMs = DEFAULT_TTL) {
  return (req, res, next) => {
    // Кешируем только GET без авторизации (админ видит другие данные)
    if (req.method !== 'GET') return next()
    if (req.headers.authorization) return next()

    const key = req.originalUrl || req.url

    const cached = cache.get(key)
    if (cached && Date.now() - cached.time < cached.ttl) {
      res.setHeader('X-Cache', 'HIT')
      return res.json(cached.data)
    }

    // Перехватываем res.json чтобы сохранить ответ в кеш
    const originalJson = res.json.bind(res)
    res.json = (data) => {
      if (res.statusCode === 200) {
        cache.set(key, { data, time: Date.now(), ttl: ttlMs })
      }
      res.setHeader('X-Cache', 'MISS')
      return originalJson(data)
    }

    next()
  }
}

// Для принудительной очистки кеша (например, после создания/удаления статьи).
// Чистит локальный Map + рассылает остальным воркерам через Redis.
export function invalidateCache(pattern) {
  localInvalidate(pattern)
  if (pub) pub.publish(INVALIDATE_CHANNEL, pattern).catch(() => {})
}
