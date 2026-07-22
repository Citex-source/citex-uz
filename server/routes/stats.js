import { Router } from 'express'
import { Op, fn, col, literal } from 'sequelize'
import Article from '../models/Article.js'
import Journal from '../models/Journal.js'
import Author from '../models/Author.js'
import Organization from '../models/Organization.js'
import User from '../models/User.js'
import Subscription from '../models/Subscription.js'
import ActivityLog from '../models/ActivityLog.js'
import { auth, admin } from '../middleware/auth.js'
import { sequelize } from '../config/db.js'
import { cached } from '../utils/cache.js'

const router = Router()

router.get('/dashboard', auth, admin, async (req, res) => {
  try {
    const [articles, journals, authors, users, activeSubscriptions, recentLogs, recentArticles] = await Promise.all([
      Article.count(),
      Journal.count(),
      Author.count(),
      User.count(),
      Subscription.count({ where: { status: 'active' } }),
      ActivityLog.findAll({
        order: [['createdAt', 'DESC']],
        limit: 10,
        include: [{ model: User, attributes: ['name'] }],
      }),
      Article.findAll({
        order: [['createdAt', 'DESC']],
        limit: 5,
        attributes: ['id', 'title', 'views', 'publishedAt', 'categoryName', 'status'],
      }),
    ])

    // Weekly stats
    const now = new Date()
    const weekStart = new Date(now)
    weekStart.setDate(weekStart.getDate() - 6)
    weekStart.setHours(0, 0, 0, 0)

    const weeklyAgg = await Article.findAll({
      attributes: [
        [fn('DATE', col('publishedAt')), 'day'],
        [fn('COUNT', col('id')), 'count'],
      ],
      where: {
        status: 'approved',
        publishedAt: { [Op.gte]: weekStart },
      },
      group: [fn('DATE', col('publishedAt'))],
      raw: true,
    })
    const weeklyMap = Object.fromEntries(weeklyAgg.map(d => [d.day, parseInt(d.count, 10)]))
    const weeklyViews = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now)
      d.setDate(d.getDate() - (6 - i))
      const key = d.toISOString().slice(0, 10)
      return weeklyMap[key] || 0
    })

    res.json({
      counts: { articles, journals, authors, users, activeSubscriptions },
      weeklyViews,
      recentArticles,
      recentLogs,
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Public stats (кеш 5 минут)
router.get('/public', cached('stats:public', 5 * 60 * 1000), async (req, res) => {
  try {
    const [totalArticles, totalJournals, totalAuthors, totalOrganizations, categoryCounts] = await Promise.all([
      Article.count({ where: { status: 'approved' } }),
      Journal.count(),
      Author.count(),
      Organization.count(),
      Article.findAll({
        attributes: ['categoryName', [fn('COUNT', col('id')), 'count']],
        where: { status: 'approved', categoryName: { [Op.ne]: '' } },
        group: ['categoryName'],
        raw: true,
      }),
    ])

    res.json({
      totalArticles,
      totalJournals,
      totalAuthors,
      totalOrganizations,
      categories: categoryCounts.map(c => ({ name: c.categoryName, count: parseInt(c.count, 10) })),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Article growth by year (кеш 1 час)
router.get('/growth', cached('stats:growth', 60 * 60 * 1000), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear()
    const rows = await Article.findAll({
      attributes: [
        [fn('YEAR', col('publishedAt')), 'year'],
        [fn('COUNT', col('id')), 'count'],
      ],
      where: {
        status: 'approved',
        publishedAt: { [Op.ne]: null },
      },
      group: [fn('YEAR', col('publishedAt'))],
      order: [[fn('YEAR', col('publishedAt')), 'ASC']],
      raw: true,
    })

    const growth = rows
      .filter(r => r.year != null)
      .map(r => ({ year: parseInt(r.year, 10), count: parseInt(r.count, 10) }))
      .filter(r => r.year >= 2000 && r.year <= currentYear)

    res.json(growth)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
