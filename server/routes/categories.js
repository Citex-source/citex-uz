import { Router } from 'express'
import { Op, fn, col } from 'sequelize'
import Category from '../models/Category.js'
import Article from '../models/Article.js'
import { auth, admin } from '../middleware/auth.js'
import { invalidateCache } from '../middleware/searchCache.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const [categories, counts] = await Promise.all([
      Category.findAll({ order: [['name', 'ASC']], limit: 200 }),
      Article.findAll({
        attributes: ['categoryName', [fn('COUNT', col('id')), 'count']],
        where: { status: 'approved', categoryName: { [Op.ne]: '' } },
        group: ['categoryName'],
        raw: true,
      }),
    ])
    const countMap = Object.fromEntries(counts.map(c => [c.categoryName, parseInt(c.count, 10)]))
    const result = categories.map(cat => {
      const json = cat.toJSON()
      json.articleCount = countMap[json.name] || 0
      return json
    })
    res.json(result)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.post('/', auth, admin, async (req, res) => {
  try {
    const { name } = req.body
    if (!name || !name.trim()) return res.status(400).json({ message: 'Название категории обязательно' })
    const { description, icon, color } = req.body
    const category = await Category.create({ name: name.trim(), description, icon, color })
    invalidateCache('categories')
    res.status(201).json(category)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.put('/:id', auth, admin, async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id)
    if (!category) return res.status(404).json({ message: 'Категория не найдена' })
    const { name, description, icon, color } = req.body
    await category.update({ name, description, icon, color })
    invalidateCache('categories')
    res.json(category)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id)
    if (!category) return res.status(404).json({ message: 'Категория не найдена' })
    await category.destroy()
    invalidateCache('categories')
    res.json({ message: 'Категория удалена' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
