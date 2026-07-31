// Управление согласием на cookie (Cookie Policy §3): хранение выбора + фиксация на бэкенде.
import { api } from '../lib/api'

const KEY = 'citex_cookie_consent'
export const COOKIE_VERSION = '2026.07'
const OPEN_EVENT = 'citex:open-cookie-settings'

// Необязательные категории по умолчанию ВЫКЛЮЧЕНЫ (§3.2).
export const DEFAULT_CATEGORIES = { necessary: true, functional: false, analytics: false, marketing: false }

export function getConsent() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}

export function saveConsent(categories) {
  const record = {
    version: COOKIE_VERSION,
    at: new Date().toISOString(),
    categories: { ...categories, necessary: true },
  }
  try { localStorage.setItem(KEY, JSON.stringify(record)) } catch { /* ignore */ }
  // Best-effort фиксация факта согласия на сервере (дата/время/версия/категории + IP на бэкенде).
  api.post('/consent/cookie', record).catch(() => {})
  return record
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

export function onOpenCookieSettings(handler) {
  window.addEventListener(OPEN_EVENT, handler)
  return () => window.removeEventListener(OPEN_EVENT, handler)
}
