import { Router } from 'express'
import { Op } from 'sequelize'
import Article from '../models/Article.js'
import ArticleKeyword from '../models/ArticleKeyword.js'
import Author from '../models/Author.js'
import Journal from '../models/Journal.js'
import { auth } from '../middleware/auth.js'
import { articleListIncludes } from '../utils/articleHelpers.js'

const router = Router()

router.get('/', auth, async (req, res) => {
  try {
    const { q, type = 'all', page = 1, limit = 12 } = req.query
    if (!q || q.trim().length < 2) return res.json({ articles: [], authors: [], journals: [], total: 0 })
    if (q.length > 500) return res.status(400).json({ message: 'Поисковый запрос слишком длинный (макс. 500)' })

    const like = `%${q.trim()}%`
    const results = {}
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12))
    const pageNum = Math.max(1, parseInt(page, 10) || 1)

    if (type === 'all' || type === 'articles') {
      // Find article IDs matching keywords
      const kwIds = (await ArticleKeyword.findAll({
        attributes: ['articleId'],
        where: { keyword: { [Op.like]: like } },
        raw: true,
      })).map(r => r.articleId)

      results.articles = await Article.findAll({
        where: {
          status: 'approved',
          [Op.or]: [
            { title: { [Op.like]: like } },
            { abstract: { [Op.like]: like } },
            ...(kwIds.length ? [{ id: { [Op.in]: kwIds } }] : []),
          ],
        },
        order: [['views', 'DESC']],
        offset: (pageNum - 1) * limitNum,
        limit: limitNum,
        include: articleListIncludes,
      })
    }

    if (type === 'all' || type === 'authors') {
      results.authors = await Author.findAll({
        where: { name: { [Op.like]: like } },
        order: [['citations', 'DESC']],
        limit: 10,
      })
    }

    if (type === 'all' || type === 'journals') {
      results.journals = await Journal.findAll({
        where: { name: { [Op.like]: like } },
        limit: 10,
      })
    }

    res.json(results)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
