import { Router } from 'express'
import { Op } from 'sequelize'
import Journal from '../models/Journal.js'
import Category from '../models/Category.js'
import ActivityLog from '../models/ActivityLog.js'
import { auth, admin } from '../middleware/auth.js'
import { cached, invalidate } from '../utils/cache.js'

const router = Router()

router.get('/', cached('journals:list', 3 * 60 * 1000), async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 500, 1000)
    const sortParam = req.query.sort || '-createdAt'
    const desc = sortParam.startsWith('-')
    const field = desc ? sortParam.slice(1) : sortParam
    const allowedSort = ['createdAt', 'name', 'articleCount', 'issn']
    const sortField = allowedSort.includes(field) ? field : 'createdAt'

    const where = {}
    // Hide collection entries (UniLibrary imports) from journal list
    where.name = { [Op.notLike]: '[Коллекция]%' }
    if (req.query.search) {
      where.name = { [Op.and]: [{ [Op.notLike]: '[Коллекция]%' }, { [Op.like]: `%${req.query.search}%` }] }
    }
    const { count, rows } = await Journal.findAndCountAll({
      where,
      include: [{ model: Category, attributes: ['id', 'name'] }],
      order: [[sortField, desc ? 'DESC' : 'ASC']],
      limit,
    })
    res.json({ journals: rows, total: count })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const journal = await Journal.findByPk(req.params.id, {
      include: [{ model: Category, attributes: ['id', 'name'] }],
    })
    if (!journal) return res.status(404).json({ message: 'Журнал не найден' })
    res.json(journal)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.post('/', auth, admin, async (req, res) => {
  try {
    const { name, issn, color, cover, description, categoryId } = req.body
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Название журнала обязательно' })
    }
    const journal = await Journal.create({ name, issn, color, cover, description, categoryId: categoryId || null })
    invalidate('journals:list')
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'create', target: `journal: ${journal.name}` })
    res.status(201).json(journal)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.put('/:id', auth, admin, async (req, res) => {
  try {
    const journal = await Journal.findByPk(req.params.id)
    if (!journal) return res.status(404).json({ message: 'Журнал не найден' })
    const { name, issn, color, cover, description, articleCount, categoryId } = req.body
    await journal.update({ name, issn, color, cover, description, articleCount, categoryId: categoryId || null })
    invalidate('journals:list')
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'update', target: `journal: ${journal.name}` })
    res.json(journal)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const journal = await Journal.findByPk(req.params.id)
    if (!journal) return res.status(404).json({ message: 'Журнал не найден' })
    await journal.destroy()
    invalidate('journals:list')
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'delete', target: `journal: ${journal.name}` })
    res.json({ message: 'Журнал удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
