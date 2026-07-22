import { Router } from 'express'
import { Op } from 'sequelize'
import Author from '../models/Author.js'
import Article from '../models/Article.js'
import ArticleAuthor from '../models/ArticleAuthor.js'
import ActivityLog from '../models/ActivityLog.js'
import { auth, admin } from '../middleware/auth.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const { search, featured } = req.query
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const where = {}
    if (search) where.name = { [Op.like]: `%${search}%` }
    if (featured === 'true') where.featured = true

    const { count: total, rows: authors } = await Author.findAndCountAll({
      where,
      order: [['citations', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })
    res.json({ authors, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const author = await Author.findByPk(req.params.id)
    if (!author) return res.status(404).json({ message: 'Автор не найден' })
    res.json(author)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.get('/:id/articles', async (req, res) => {
  try {
    const author = await Author.findByPk(req.params.id)
    if (!author) return res.status(404).json({ message: 'Автор не найден' })

    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20))

    const articleIds = await ArticleAuthor.findAll({
      where: { name: author.name },
      attributes: ['articleId'],
      raw: true,
    })
    const ids = articleIds.map(r => r.articleId)

    if (ids.length === 0) {
      return res.json({ articles: [], total: 0, page, pages: 0 })
    }

    const { count, rows } = await Article.findAndCountAll({
      where: { id: { [Op.in]: ids }, status: 'approved' },
      order: [['publishedAt', 'DESC']],
      offset: (page - 1) * limit,
      limit,
      include: [{ model: ArticleAuthor, order: [['sortOrder', 'ASC']] }],
      distinct: true,
    })

    res.json({ articles: rows, total: count, page, pages: Math.ceil(count / limit) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Ошибка сервера' })
  }
})

router.post('/', auth, admin, async (req, res) => {
  try {
    const { name, institution, email, avatar, bio, location, field, articles, citations, hIndex, inRating, featured, orcid, instagram, facebook, telegram, twitter, linkedin, website, googleScholar, scopusId, researchGate } = req.body
    const author = await Author.create({ name, institution, email, avatar, bio, location, field, articles, citations, hIndex, inRating, featured, orcid, instagram, facebook, telegram, twitter, linkedin, website, googleScholar, scopusId, researchGate })
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'create', target: `author: ${author.name}` })
    res.status(201).json(author)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.put('/:id', auth, admin, async (req, res) => {
  try {
    const author = await Author.findByPk(req.params.id)
    if (!author) return res.status(404).json({ message: 'Автор не найден' })
    const { name, institution, email, avatar, bio, location, field, articles, citations, hIndex, inRating, featured, orcid, instagram, facebook, telegram, twitter, linkedin, website, googleScholar, scopusId, researchGate } = req.body
    await author.update({ name, institution, email, avatar, bio, location, field, articles, citations, hIndex, inRating, featured, orcid, instagram, facebook, telegram, twitter, linkedin, website, googleScholar, scopusId, researchGate })
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'update', target: `author: ${author.name}` })
    res.json(author)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const author = await Author.findByPk(req.params.id)
    if (!author) return res.status(404).json({ message: 'Автор не найден' })
    await author.destroy()
    await ActivityLog.create({ userId: req.user.id, userName: req.user.name, action: 'delete', target: `author: ${author.name}` })
    res.json({ message: 'Автор удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
