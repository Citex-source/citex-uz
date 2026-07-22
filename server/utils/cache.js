// HTTP-ответный кэш, SHARED через Redis (cluster.js форкает ~8 воркеров —
// in-memory Map не делился между ними → каждый запрос пересчитывался).
import Redis from "ioredis"

const redis = new Redis({
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: parseInt(process.env.REDIS_PORT || "6379"),
  password: process.env.REDIS_PASSWORD || undefined,
  enableOfflineQueue: false,
})
redis.on("error", e => console.warn("[httpCache] redis err:", e.message.slice(0, 80)))

const PREFIX = "httpcache:"

export function cached(prefix, ttlMs) {
  const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000))
  return async (req, res, next) => {
    const cacheKey = PREFIX + prefix + ":" + req.originalUrl
    // x-cache-warm: 1 (прогрев-крон) — форсит пересчёт, пишет в общий ключ.
    const warm = req.headers["x-cache-warm"] === "1"
    if (!warm) {
      try {
        const v = await redis.get(cacheKey)
        if (v) return res.json(JSON.parse(v))
      } catch (e) { /* redis недоступен → честный пересчёт */ }
    }
    const originalJson = res.json.bind(res)
    res.json = (data) => {
      redis.setex(cacheKey, ttlSec, JSON.stringify(data)).catch(() => {})
      return originalJson(data)
    }
    next()
  }
}

export function invalidate(prefix) {
  const match = PREFIX + prefix + ":*"
  try {
    const stream = redis.scanStream({ match, count: 100 })
    stream.on("data", keys => { if (keys.length) redis.del(...keys).catch(() => {}) })
  } catch (e) { /* no-op */ }
}
