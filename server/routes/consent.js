import { Router } from 'express'
import { optionalAuth } from '../middleware/auth.js'
import ConsentLog from '../models/ConsentLog.js'

const router = Router()

const clientIp = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || ''
const ua = (req) => String(req.headers['user-agent'] || '').slice(0, 500)

// POST /api/consent/cookie — фиксация выбора в cookie-баннере (публично; userId — если авторизован).
router.post('/cookie', optionalAuth, async (req, res) => {
  try {
    const { version, categories } = req.body || {}
    const cats = categories && typeof categories === 'object' ? categories : {}
    const granted = !!(cats.functional || cats.analytics || cats.marketing)
    await ConsentLog.create({
      userId: req.user?.id || null,
      type: 'cookie',
      version: String(version || '').slice(0, 32),
      granted,
      categories: JSON.stringify(cats).slice(0, 2000),
      ip: clientIp(req),
      userAgent: ua(req),
    })
    res.json({ ok: true })
  } catch (error) {
    console.error('[consent/cookie]', error?.message)
    // не мешаем UX — баннер не должен падать
    res.json({ ok: false })
  }
})

export default router
