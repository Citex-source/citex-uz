import { Router } from 'express'
import { Op } from 'sequelize'
import User from '../models/User.js'
import Subscription from '../models/Subscription.js'
import ActivityLog from '../models/ActivityLog.js'
import { auth, admin, invalidateUserCache } from '../middleware/auth.js'

const router = Router()

// Get all users (admin)
router.get('/', auth, admin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role } = req.query
    const where = {}
    if (search) {
      const like = `%${search}%`
      where[Op.or] = [
        { name: { [Op.like]: like } },
        { email: { [Op.like]: like } },
      ]
    }
    if (role) where.role = role

    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))
    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const { count: total, rows: users } = await User.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })

    res.json({ users, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Update user role
router.put('/:id/role', auth, admin, async (req, res) => {
  try {
    const { role } = req.body
    const VALID_ROLES = ['user', 'admin', 'superadmin']
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Недопустимая роль' })
    }
    if (role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Только суперадмин может назначать суперадминов' })
    }
    // Prevent superadmin from downgrading own role
    if (String(req.params.id) === String(req.user.id) && req.user.role === 'superadmin' && role !== 'superadmin') {
      return res.status(403).json({ message: 'Суперадмин не может понизить свою роль' })
    }
    const user = await User.findByPk(req.params.id)
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' })
    // Admin cannot change superadmin's role
    if (user.role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Только суперадмин может изменять роль суперадмина' })
    }
    await user.update({ role })
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'change_role', target: `user: ${user.name} → ${role}`,
    })
    res.json(user)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Ban / unban user
router.put('/:id/ban', auth, admin, async (req, res) => {
  try {
    const banned = !!req.body.banned
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ message: 'Нельзя забанить собственный аккаунт' })
    }
    const user = await User.findByPk(req.params.id)
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' })
    if (user.role === 'superadmin') {
      return res.status(403).json({ message: 'Нельзя забанить суперадмина' })
    }
    await user.update({ banned })
    invalidateUserCache(user.id)  // ban takes effect immediately, not after the 2-min auth cache TTL
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: banned ? 'ban_user' : 'unban_user', target: `${user.name} (${user.email})`,
    })
    res.json({ id: user.id, banned })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Delete user
router.delete('/:id', auth, admin, async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ message: 'Нельзя удалить собственный аккаунт' })
    }
    const user = await User.findByPk(req.params.id)
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' })
    if (user.role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Только суперадмин может удалить суперадмина' })
    }
    await Subscription.destroy({ where: { userId: req.params.id } })
    await user.destroy()
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'delete', target: `user: ${user.name}`,
    })
    res.json({ message: 'Пользователь удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
