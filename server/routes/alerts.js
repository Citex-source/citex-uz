import { Router } from 'express'
import { Op } from 'sequelize'
import AlertSubscription from '../models/AlertSubscription.js'
import Article from '../models/Article.js'
import { auth } from '../middleware/auth.js'

const router = Router()

// Get user's alerts
router.get('/', auth, async (req, res) => {
  try {
    const alerts = await AlertSubscription.findAll({ where: { userId: req.user.id }, order: [['createdAt', 'DESC']] })
    res.json(alerts)
  } catch (err) {
    res.status(500).json({ message: 'Ошибка' })
  }
})

// Create alert
router.post('/', auth, async (req, res) => {
  try {
    const { keywords, categoryId, journalId, frequency } = req.body
    if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
      return res.status(400).json({ message: 'Укажите ключевые слова' })
    }
    const count = await AlertSubscription.count({ where: { userId: req.user.id } })
    if (count >= 10) return res.status(400).json({ message: 'Максимум 10 алертов' })

    const alert = await AlertSubscription.create({
      userId: req.user.id,
      keywords: keywords.slice(0, 10),
      categoryId: categoryId || null,
      journalId: journalId || null,
      frequency: frequency || 'weekly',
    })
    res.status(201).json(alert)
  } catch (err) {
    res.status(500).json({ message: 'Ошибка создания алерта' })
  }
})

// Delete alert
router.delete('/:id', auth, async (req, res) => {
  try {
    const alert = await AlertSubscription.findOne({ where: { id: req.params.id, userId: req.user.id } })
    if (!alert) return res.status(404).json({ message: 'Алерт не найден' })
    await alert.destroy()
    res.json({ message: 'Удалён' })
  } catch (err) {
    res.status(500).json({ message: 'Ошибка' })
  }
})

// Check new articles for alert (manual trigger or cron)
router.get('/check', auth, async (req, res) => {
  try {
    const alerts = await AlertSubscription.findAll({ where: { userId: req.user.id, active: true } })
    const results = []

    for (const alert of alerts) {
      const since = alert.lastNotified || new Date(Date.now() - 7 * 86400000)
      const where = { status: 'approved', createdAt: { [Op.gt]: since } }

      if (alert.categoryId) where.categoryId = alert.categoryId
      if (alert.journalId) where.journalId = alert.journalId

      // Keyword matching
      const kw = alert.keywords || []
      if (kw.length > 0) {
        where[Op.or] = kw.map(k => ({
          [Op.or]: [
            { title: { [Op.like]: `%${k}%` } },
            { abstract: { [Op.like]: `%${k}%` } },
          ]
        }))
      }

      const newArticles = await Article.findAll({
        where,
        attributes: ['id', 'title', 'publishedAt', 'categoryName'],
        limit: 20,
        order: [['createdAt', 'DESC']],
      })

      results.push({
        alertId: alert.id,
        keywords: alert.keywords,
        newCount: newArticles.length,
        articles: newArticles,
      })
    }

    res.json(results)
  } catch (err) {
    res.status(500).json({ message: 'Ошибка проверки алертов' })
  }
})

export default router
