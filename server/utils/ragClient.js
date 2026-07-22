/**
 * Thin wrapper around fetch() for calling the FastAPI RAG service.
 *
 * Every outbound call includes the X-Internal-Token header that the RAG service
 * validates via security.require_internal_token. This stops an attacker from
 * bypassing tier limits by hitting FastAPI directly (iptables is layer 3, this
 * is layer 7 defense-in-depth).
 *
 * Usage: drop-in replacement for `fetch(url, opts)` when url is http://localhost:8100/...
 */

const RAG_BASE = 'http://localhost:8100'
const INTERNAL_TOKEN = process.env.RAG_INTERNAL_TOKEN || ''

export function ragFetch(pathOrUrl, opts = {}) {
  const url = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `${RAG_BASE}${pathOrUrl}`

  const headers = { ...(opts.headers || {}) }
  if (INTERNAL_TOKEN) {
    headers['X-Internal-Token'] = INTERNAL_TOKEN
  }
  // Дефолтный потолок 290s (< nginx proxy_read_timeout 300s) для тяжёлых
  // RAG-инструментов, чтобы Node не висел вечно. Свой signal не перетираем.
  const signal = opts.signal || AbortSignal.timeout(290000)
  return fetch(url, { ...opts, headers, signal })
}

export const RAG_URL = RAG_BASE
