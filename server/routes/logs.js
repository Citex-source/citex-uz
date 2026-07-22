import { Router } from 'express'
import ActivityLog from '../models/ActivityLog.js'
import User from '../models/User.js'
import { auth, admin, superadmin } from '../middleware/auth.js'

const router = Router()

router.get('/', auth, admin, async (req, res) => {
  try {
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50))
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const { count: total, rows: logs } = await ActivityLog.findAndCountAll({
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
      include: [{ model: User, attributes: ['name', 'email'] }],
    })
    res.json({ logs, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Clear all logs
router.delete('/', auth, superadmin, async (req, res) => {
  try {
    const deletedCount = await ActivityLog.destroy({ where: {}, truncate: true })
    res.json({ message: `Удалено ${deletedCount} записей` })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
