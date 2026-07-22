/**
 * Groq key-rotation pool — для оркестра (анализ/классификация/реранк, пачки).
 *
 * Несколько бесплатных ключей крутятся round-robin. При 429 (rate/TPM лимит) ключ
 * уходит в кулдаун на 60с и берётся следующий; при 401/403 (мёртвый ключ) — на 1ч.
 * Финальный ответ юзеру это НЕ трогает (он на relay/Claude).
 *
 * Ключи: env GROQ_API_KEYS="key1,key2,..." (или одиночный GROQ_API_KEY).
 */
// Ключи читаем ЛЕНИВО (на каждый вызов), а не на загрузке модуля — иначе при импорте
// раньше dotenv пул будет пустым. Кэшируем разбор по строке env.
let _keysCache = null, _keysRaw = null
function getKeys() {
  const raw = process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || ''
  if (raw !== _keysRaw) { _keysRaw = raw; _keysCache = raw.split(',').map(s => s.trim()).filter(Boolean) }
  return _keysCache
}

const cooldownUntil = new Map()   // key -> timestamp (мс), до которого ключ выключен
let rr = 0                         // round-robin указатель

function liveKeys() {
  const now = Date.now()
  return getKeys().filter(k => !(cooldownUntil.get(k) > now))
}

/**
 * Вызов groq chat/completions через пул. Возвращает fetch Response (resp.ok) или null,
 * если все ключи выбиты. Бросает только AbortError.
 */
export async function groqChat({ model, messages, max_tokens = 1500, temperature = 0, signal, stream = false }) {
  if (!getKeys().length) return null
  const live = liveKeys()
  const order = live.length ? live : getKeys()   // если все в кулдауне — пробуем по кругу всё равно
  for (let i = 0; i < order.length; i++) {
    const key = order[(rr + i) % order.length]
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
        body: JSON.stringify({ model, messages, max_tokens: Math.min(max_tokens, 4000), temperature, stream }),
        signal,
      })
      if (resp.ok) { rr = (rr + i + 1) % order.length; return resp }
      if (resp.status === 429) { cooldownUntil.set(key, Date.now() + 60_000); continue }       // лимит → 60с
      if (resp.status === 401 || resp.status === 403) { cooldownUntil.set(key, Date.now() + 3600_000); continue } // мёртвый → 1ч
      // прочие коды (413/500…) — пробуем следующий ключ молча
    } catch (e) {
      if (e.name === 'AbortError') throw e
      // сетевой сбой — следующий ключ
    }
  }
  return null
}

export function groqPoolStatus() {
  const now = Date.now()
  return {
    total: getKeys().length,
    live: liveKeys().length,
    cooling: getKeys().filter(k => cooldownUntil.get(k) > now).length,
  }
}
