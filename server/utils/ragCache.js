// Redis-backed answer + embedding cache for RAG
import Redis from "ioredis"
import crypto from "node:crypto"

const redis = new Redis({
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: parseInt(process.env.REDIS_PORT || "6379"),
  password: process.env.REDIS_PASSWORD || undefined,
  enableOfflineQueue: false,
})
redis.on("error", e => console.warn("[ragCache] redis err:", e.message.slice(0, 100)))

const PREFIX = "rag:cache:"
const TTL_ANSWER = 7 * 24 * 3600  // 7 days
const TTL_EMBED = 30 * 24 * 3600  // 30 days

function key(scope, data) {
  const h = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 24)
  return `${PREFIX}${scope}:${h}`
}

// #1 retrieval isolation: RAG_ANSWER_CACHE=off fully disables the answer+analysis
// caches (every request retrieves fresh — no cross-request corpus reuse). The "v2"
// namespace also dead-keys every pre-fix entry that was stored under the old,
// under-specified {q,lang,mode} key (which omitted tier/domain/format and could serve
// one request's corpus — e.g. a pro answer — to another request with the same text).
const ANSWER_CACHE_ON = () => process.env.RAG_ANSWER_CACHE !== "off"

export async function getCachedAnswer(query, opts = {}) {
  if (!ANSWER_CACHE_ON()) return null
  try {
    const v = await redis.get(key("ans:v2", { q: query.toLowerCase().trim(), ...opts }))
    return v ? JSON.parse(v) : null
  } catch { return null }
}

export async function setCachedAnswer(query, opts, answer) {
  if (!ANSWER_CACHE_ON()) return
  try {
    await redis.setex(key("ans:v2", { q: query.toLowerCase().trim(), ...opts }), TTL_ANSWER, JSON.stringify(answer))
  } catch (e) { console.warn("[ragCache] setAnswer err:", e.message.slice(0, 80)) }
}

export async function getCachedEmbed(text) {
  try {
    const v = await redis.get(key("emb", text))
    return v ? JSON.parse(v) : null
  } catch { return null }
}

export async function setCachedEmbed(text, vector) {
  try {
    await redis.setex(key("emb", text), TTL_EMBED, JSON.stringify(vector))
  } catch {}
}

// ─── Analysis cache (анализ зависит ТОЛЬКО от текста запроса → кэшируем надолго).
// Главный рычаг throughput: повторные/похожие запросы скипают LLM-анализ. TTL 14 дней.
const TTL_ANALYSIS = 14 * 24 * 3600
export async function getCachedAnalysis(userText) {
  if (!ANSWER_CACHE_ON()) return null
  try {
    const v = await redis.get(key("analysis:v2", userText.toLowerCase().trim().replace(/\s+/g, " ")))
    return v ? JSON.parse(v) : null
  } catch { return null }
}
export async function setCachedAnalysis(userText, analysis) {
  if (!ANSWER_CACHE_ON()) return
  try {
    await redis.setex(key("analysis:v2", userText.toLowerCase().trim().replace(/\s+/g, " ")), TTL_ANALYSIS, JSON.stringify(analysis))
  } catch {}
}

export async function cacheStats() {
  try {
    const k = await redis.dbsize()
    return { keys: k }
  } catch { return { keys: 0 } }
}

// ─── Smart search cache (10 min TTL, отдельный namespace) ────────────────
const TTL_SMART = 600  // 10 min

export async function getCachedSmartSearch(query) {
  try {
    const v = await redis.get(key("smartq", query.toLowerCase().trim()))
    return v ? JSON.parse(v) : null
  } catch { return null }
}

export async function setCachedSmartSearch(query, payload) {
  try {
    await redis.setex(key("smartq", query.toLowerCase().trim()), TTL_SMART, JSON.stringify(payload))
  } catch (e) { /* ignore */ }
}
