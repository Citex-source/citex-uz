import { Router } from 'express'
import { Op } from 'sequelize'
import Organization from '../models/Organization.js'
import ActivityLog from '../models/ActivityLog.js'
import { auth, admin } from '../middleware/auth.js'
import { invalidateCache } from '../middleware/searchCache.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const { search, city } = req.query
    const where = {}
    if (search) {
      const like = `%${search}%`
      where[Op.or] = [{ name: { [Op.like]: like } }, { short: { [Op.like]: like } }]
    }
    if (city) where.city = city
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 100))

    const { count: total, rows: orgs } = await Organization.findAndCountAll({
      where,
      order: [['name', 'ASC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })
    res.json({ organizations: orgs, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.post('/', auth, admin, async (req, res) => {
  try {
    const { name, short, city, address, phone, email, website, logo, description } = req.body
    const org = await Organization.create({ name, short, city, address, phone, email, website, logo, description })
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'create', target: `organization: ${org.name}`,
    })
    invalidateCache('organizations')
    res.status(201).json(org)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.put('/:id', auth, admin, async (req, res) => {
  try {
    const org = await Organization.findByPk(req.params.id)
    if (!org) return res.status(404).json({ message: 'Организация не найдена' })
    const { name, short, city, address, phone, email, website, logo, description } = req.body
    await org.update({ name, short, city, address, phone, email, website, logo, description })
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'update', target: `organization: ${org.name}`,
    })
    invalidateCache('organizations')
    res.json(org)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const org = await Organization.findByPk(req.params.id)
    if (!org) return res.status(404).json({ message: 'Организация не найдена' })
    await org.destroy()
    await ActivityLog.create({
      userId: req.user.id, userName: req.user.name,
      action: 'delete', target: `organization: ${org.name}`,
    })
    invalidateCache('organizations')
    res.json({ message: 'Организация удалена' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
