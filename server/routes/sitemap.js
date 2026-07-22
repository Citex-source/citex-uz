import { Router } from 'express'
import Article from '../models/Article.js'
import Journal from '../models/Journal.js'
import Author from '../models/Author.js'
import BlogPost from '../models/BlogPost.js'

const router = Router()
const BASE_URL = "https://citex.uz"
const MAX_URLS_PER_SITEMAP = 45000

// ---- Sitemap Index (root) ----
router.get('/sitemap.xml', async (req, res) => {
  try {
    const articleCount = await Article.count({ where: { status: 'approved' } })
    const authorCount = await Author.count()

    const articleSitemaps = Math.ceil(Math.min(articleCount, 500000) / MAX_URLS_PER_SITEMAP)
    const authorSitemaps = Math.ceil(Math.min(authorCount, 500000) / MAX_URLS_PER_SITEMAP)

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

    // Static + journals + blog
    xml += `  <sitemap><loc>${BASE_URL}/sitemap-static.xml</loc></sitemap>\n`

    // Article sub-sitemaps
    for (let i = 1; i <= articleSitemaps; i++) {
      xml += `  <sitemap><loc>${BASE_URL}/sitemap-articles-${i}.xml</loc></sitemap>\n`
    }

    // Author sub-sitemaps
    for (let i = 1; i <= authorSitemaps; i++) {
      xml += `  <sitemap><loc>${BASE_URL}/sitemap-authors-${i}.xml</loc></sitemap>\n`
    }

    xml += '</sitemapindex>'

    res.set('Content-Type', 'application/xml')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('Sitemap index error:', err.message)
    res.status(500).send('Error generating sitemap index')
  }
})

// ---- Static pages + Journals + Blog ----
router.get('/sitemap-static.xml', async (req, res) => {
  try {
    const staticPages = [
      '', '/articles', '/journals', '/authors', '/categories', '/organizations',
      '/blog', '/about', '/pricing', '/search', '/login', '/register',
      '/page/offer', '/page/privacy', '/page/copyright', '/page/license',
      '/page/open-access', '/page/terms', '/reference-check',
    ]

    const [journals, posts] = await Promise.all([
      Journal.findAll({ attributes: ['id', 'updatedAt'], raw: true }),
      BlogPost.findAll({ attributes: ['slug', 'updatedAt'], where: { status: 'published' }, raw: true }),
    ])

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

    for (const page of staticPages) {
      xml += `  <url><loc>${BASE_URL}${page}</loc><changefreq>weekly</changefreq><priority>${page === '' ? '1.0' : '0.8'}</priority></url>\n`
    }
    for (const j of journals) {
      xml += `  <url><loc>${BASE_URL}/journals/${j.id}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`
    }
    for (const p of posts) {
      xml += `  <url><loc>${BASE_URL}/blog/${p.slug}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`
    }

    xml += '</urlset>'
    res.set('Content-Type', 'application/xml')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('Sitemap static error:', err.message)
    res.status(500).send('Error generating sitemap')
  }
})

// ---- Article sub-sitemaps ----
router.get('/sitemap-articles-:page.xml', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.params.page) || 1)
    const offset = (page - 1) * MAX_URLS_PER_SITEMAP

    const articles = await Article.findAll({
      attributes: ['id', 'updatedAt'],
      where: { status: 'approved' },
      order: [['id', 'ASC']],
      offset,
      limit: MAX_URLS_PER_SITEMAP,
      raw: true,
    })

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

    for (const a of articles) {
      const date = a.updatedAt ? new Date(a.updatedAt).toISOString().split('T')[0] : ''
      xml += `  <url><loc>${BASE_URL}/articles/${a.id}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}<changefreq>monthly</changefreq><priority>0.6</priority></url>\n`
    }

    xml += '</urlset>'
    res.set('Content-Type', 'application/xml')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('Sitemap articles error:', err.message)
    res.status(500).send('Error generating sitemap')
  }
})

// ---- Author sub-sitemaps ----
router.get('/sitemap-authors-:page.xml', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.params.page) || 1)
    const offset = (page - 1) * MAX_URLS_PER_SITEMAP

    const authors = await Author.findAll({
      attributes: ['id', 'updatedAt'],
      order: [['id', 'ASC']],
      offset,
      limit: MAX_URLS_PER_SITEMAP,
      raw: true,
    })

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

    for (const a of authors) {
      xml += `  <url><loc>${BASE_URL}/authors/${a.id}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>\n`
    }

    xml += '</urlset>'
    res.set('Content-Type', 'application/xml')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('Sitemap authors error:', err.message)
    res.status(500).send('Error generating sitemap')
  }
})

export default router
