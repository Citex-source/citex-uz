import { Router } from 'express'
import BlogPost from '../models/BlogPost.js'
import { auth, admin } from '../middleware/auth.js'
import { invalidateCache } from '../middleware/searchCache.js'

const router = Router()

// Public: published posts
router.get('/', async (req, res) => {
  try {
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12))

    const { count: total, rows: posts } = await BlogPost.findAndCountAll({
      where: { status: 'published' },
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })

    res.json({ posts, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: all posts
router.get('/admin/all', auth, admin, async (req, res) => {
  try {
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50))

    const { count: total, rows: posts } = await BlogPost.findAndCountAll({
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })
    res.json({ posts, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: single post by ID
router.get('/admin/:id', auth, admin, async (req, res) => {
  try {
    const post = await BlogPost.findByPk(req.params.id)
    if (!post) return res.status(404).json({ message: 'Пост не найден' })
    res.json(post)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Public: single post by slug
router.get('/:slug', async (req, res) => {
  try {
    const post = await BlogPost.findOne({ where: { slug: req.params.slug, status: 'published' } })
    if (!post) return res.status(404).json({ message: 'Пост не найден' })
    await post.increment('views')
    res.json(post)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: create post
router.post('/', auth, admin, async (req, res) => {
  try {
    const { sanitizeText, sanitizeHtml } = await import('../utils/sanitize.js')
    const title = sanitizeText(req.body.title)
    const titleUz = sanitizeText(req.body.titleUz)
    const excerpt = sanitizeText(req.body.excerpt)
    const excerptUz = sanitizeText(req.body.excerptUz)
    const content = sanitizeHtml(req.body.content)
    const contentUz = sanitizeHtml(req.body.contentUz)
    const category = sanitizeText(req.body.category)
    const categoryUz = sanitizeText(req.body.categoryUz)
    const { coverImage, author, status } = req.body
    if (!title || !title.trim()) return res.status(400).json({ message: 'Заголовок обязателен' })
    if (content && content.length > 500000) return res.status(400).json({ message: 'Контент слишком длинный (макс. 500000)' })
    const post = await BlogPost.create({ title, titleUz, excerpt, excerptUz, content, contentUz, category, categoryUz, coverImage, author, status })
    invalidateCache('blog')
    res.status(201).json(post)
  } catch (error) {
    console.error('Blog create error:', error)
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'Пост с таким slug уже существует. Измените заголовок.' })
    }
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: update post
const BLOG_UPDATE_FIELDS = ['title', 'titleUz', 'excerpt', 'excerptUz', 'content', 'contentUz', 'category', 'categoryUz', 'coverImage', 'author', 'status']
router.put('/:id', auth, admin, async (req, res) => {
  try {
    const { sanitizeText, sanitizeHtml } = await import('../utils/sanitize.js')
    const post = await BlogPost.findByPk(req.params.id)
    if (!post) return res.status(404).json({ message: 'Пост не найден' })
    const TEXT_FIELDS = ['title', 'titleUz', 'excerpt', 'excerptUz', 'category', 'categoryUz', 'author']
    const HTML_FIELDS = ['content', 'contentUz']
    const update = {}
    for (const key of BLOG_UPDATE_FIELDS) {
      if (req.body[key] === undefined) continue
      if (TEXT_FIELDS.includes(key)) update[key] = sanitizeText(req.body[key])
      else if (HTML_FIELDS.includes(key)) update[key] = sanitizeHtml(req.body[key])
      else update[key] = req.body[key]
    }
    await post.update(update)
    invalidateCache('blog')
    res.json(post)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: delete post
router.delete('/:id', auth, admin, async (req, res) => {
  try {
    const post = await BlogPost.findByPk(req.params.id)
    if (!post) return res.status(404).json({ message: 'Пост не найден' })
    await post.destroy()
    invalidateCache('blog')
    res.json({ message: 'Пост удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
