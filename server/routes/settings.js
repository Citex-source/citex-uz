import { Router } from 'express'
import Settings from '../models/Settings.js'
import { auth, admin } from '../middleware/auth.js'
import { invalidateCache } from '../middleware/searchCache.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const settings = await Settings.findAll()
    const obj = {}
    settings.forEach(s => { obj[s.key] = s.value })
    res.json(obj)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

const ALLOWED_SETTINGS = new Set([
  'siteName', 'siteDescription', 'contactEmail', 'contactPhone',
  'address', 'logo', 'favicon', 'socialLinks', 'footerText',
  'maintenanceMode', 'registrationEnabled', 'defaultLanguage',
  'articlesPerPage', 'seoTitle', 'seoDescription', 'seoKeywords',
  'googleAnalytics',
])

router.put('/', auth, admin, async (req, res) => {
  try {
    const updates = req.body
    for (const [key, value] of Object.entries(updates)) {
      if (!ALLOWED_SETTINGS.has(key)) continue
      await Settings.set(key, value)
    }
    // Сбросить кеш GET /api/settings, иначе публичный ответ остаётся
    // устаревшим до 10 минут и изменения "не сохраняются" с виду
    invalidateCache('settings')
    res.json({ message: 'Настройки обновлены' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
