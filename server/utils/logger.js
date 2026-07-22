/**
 * Logger with sensitive-data redaction.
 *
 * Scrubs tokens, passwords, PDF payloads, matched_text, long JSON bodies
 * before printing. The goal is ops readability + GDPR hygiene: if our log
 * files are compromised, they shouldn't reveal JWTs, auth headers, user
 * submissions, or hashed emails at scale.
 */

const isProd = process.env.NODE_ENV === 'production'

// Keys whose values should be replaced with '[REDACTED]' whenever they appear
// in structured log payloads. Kept broad — better to over-redact than leak.
const SENSITIVE_KEYS = new Set([
  'password', 'passwordHash', 'password_hash',
  'token', 'accessToken', 'refreshToken', 'jwt', 'jwtSecret', 'JWT_SECRET',
  'apiKey', 'api_key', 'secret', 'clientSecret',
  'authorization', 'Authorization', 'cookie', 'Cookie', 'setCookie',
  'sessionId', 'session_id',
  'matched_text', 'chunk_text', 'matched_spans',  // plagiarism content
  'pdfBytes', 'pdf_bytes', 'file_content',
  'result_json', 'email_body',
  'creditCard', 'cardNumber', 'cvv',
])

// Keys to shorten instead of redact (IDs we still need in logs, just trimmed).
const LONG_STRING_KEYS = new Set(['text', 'html', 'markdown', 'content', 'body'])
const MAX_STRING_LEN = 200

function redactValue(key, value, depth = 0) {
  if (depth > 5) return '[DEEP]'
  if (value == null) return value
  if (SENSITIVE_KEYS.has(key)) return '[REDACTED]'

  if (typeof value === 'string') {
    // Trim long payloads even if key isn't explicitly long-string
    if (LONG_STRING_KEYS.has(key) && value.length > MAX_STRING_LEN) {
      return value.slice(0, MAX_STRING_LEN) + `…(+${value.length - MAX_STRING_LEN}ch)`
    }
    // Detect bearer tokens in raw strings
    if (/Bearer\s+[A-Za-z0-9._-]{20,}/i.test(value)) {
      return value.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    }
    return value
  }

  if (Array.isArray(value)) {
    return value.length > 50
      ? `[Array(${value.length})]`
      : value.map((v, i) => redactValue(String(i), v, depth + 1))
  }

  if (typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactValue(k, v, depth + 1)
    }
    return out
  }

  return value
}

function scrubArgs(args) {
  return args.map(a => {
    if (a instanceof Error) return a  // stack traces are fine
    if (typeof a === 'object' && a !== null) return redactValue('', a)
    if (typeof a === 'string' && a.length > 1000) {
      return a.slice(0, 1000) + `…(+${a.length - 1000}ch)`
    }
    return a
  })
}

export const logger = {
  info: (...args) => { if (!isProd) console.log(...scrubArgs(args)) },
  warn: (...args) => console.warn(...scrubArgs(args)),
  error: (...args) => console.error(...scrubArgs(args)),
  cron: (...args) => console.log('[Cron]', ...scrubArgs(args)),
}

// Exposed for use by morgan skip / middleware if needed later.
export { redactValue, scrubArgs }
