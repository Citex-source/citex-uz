import { Router } from 'express'
import geoip from 'geoip-lite'

const router = Router()

// Приватные/loopback диапазоны — их пропускаем при поиске реального клиента
const isPrivate = (ip) => !ip || /^(10\.|127\.|0\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|::1$|fc|fd)/i.test(ip)

// Реальный клиентский IP за CDN(G-Core)/nginx:
// X-Forwarded-For = "<реальный клиент>, <edge CDN>, <nginx>" — берём ЛЕВЫЙ публичный.
// НЕ x-real-ip: nginx ставит его = $remote_addr = IP edge'а CDN (не юзера) → ломало гео.
function clientIp(req) {
  const xff = (req.headers['x-forwarded-for'] || '').toString()
  const chain = xff.split(',').map((s) => s.trim().replace('::ffff:', '')).filter(Boolean)
  const firstPublic = chain.find((ip) => !isPrivate(ip))
  if (firstPublic) return firstPublic
  const real = (req.headers['x-real-ip'] || req.ip || '').toString().split(',')[0].trim().replace('::ffff:', '')
  return real
}

// GET /api/geo — определяет страну по IP -> рекомендованная валюта (RUB/UZS/USD)
router.get('/', (req, res) => {
  const ip = clientIp(req)
  let country = null
  try { country = geoip.lookup(ip)?.country || null } catch {}
  const currency = country === 'UZ' ? 'UZS' : country === 'RU' ? 'RUB' : 'USD'
  // Рекомендованный язык интерфейса: UZ → uz, СНГ → ru, остальные → en
  const CIS = ['RU', 'BY', 'KZ', 'KG', 'TJ', 'TM', 'AZ', 'AM', 'MD', 'UA', 'GE']
  const lang = country === 'UZ' ? 'uz' : CIS.includes(country) ? 'ru' : country ? 'en' : 'ru'
  // per-user ответ — CDN кэшировать НЕ должен (иначе всем отдаётся валюта первого)
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate')
  res.json({ country, currency, lang, ip })
})

export default router
