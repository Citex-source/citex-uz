import { Router } from 'express'
import Page from '../models/Page.js'
import { auth, admin } from '../middleware/auth.js'
import { invalidateCache } from '../middleware/searchCache.js'
import { sanitizeHtml } from '../utils/sanitize.js'

const router = Router()

// Собрать атрибуты модели из тела запроса.
// Поддерживает оба формата seo ({title,description} от фронта и
// {metaTitle,metaDescription}) и статус публикации (status|published).
function buildPageData(body) {
  const { title, slug, content, status, published, seo } = body
  const data = {}
  if (title !== undefined) data.title = title
  if (slug !== undefined) data.slug = slug
  // Санитайзим HTML контента (как в blog.js) — иначе stored-XSS через CmsPage
  if (content !== undefined) data.content = sanitizeHtml(content)
  // Публикация: явный published, либо статус 'published'/'active'
  if (published !== undefined) data.published = !!published
  else if (status !== undefined) data.published = status === 'published' || status === 'active'
  if (seo) {
    const metaTitle = seo.metaTitle ?? seo.title
    const metaDescription = seo.metaDescription ?? seo.description
    if (metaTitle !== undefined) data.seoMetaTitle = metaTitle
    if (metaDescription !== undefined) data.seoMetaDescription = metaDescription
    if (seo.keywords !== undefined) data.seoKeywords = seo.keywords
  }
  return data
}

router.get('/', async (req, res) => {
  try {
    const pages = await Page.findAll({ where: { published: true }, order: [['title', 'ASC']] })
    res.json(pages)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.get('/:slug', async (req, res) => {
  try {
    const page = await Page.findOne({ where: { slug: req.params.slug } })
    if (!page) return res.status(404).json({ message: 'Страница не найдена' })
    res.json(page)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.post('/', auth, admin, async (req, res) => {
  try {
    const data = buildPageData(req.body)
    const page = await Page.create(data)
    invalidateCache('pages')
    res.status(201).json(page)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.put('/:slug', auth, admin, async (req, res) => {
  try {
    const page = await Page.findOne({ where: { slug: req.params.slug } })
    if (!page) return res.status(404).json({ message: 'Страница не найдена' })
    await page.update(buildPageData(req.body))
    invalidateCache('pages')
    res.json(page)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

router.delete('/:slug', auth, admin, async (req, res) => {
  try {
    const page = await Page.findOne({ where: { slug: req.params.slug } })
    if (!page) return res.status(404).json({ message: 'Страница не найдена' })
    await page.destroy()
    invalidateCache('pages')
    res.json({ message: 'Страница удалена' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
