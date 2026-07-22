import { Router } from 'express'
import { auth } from '../middleware/auth.js'

const router = Router()

// Все external-эндпоинты требуют авторизации
router.use(auth)
const EMAIL = process.env.CONTACT_EMAIL || 'admin@inlibrary.uz'
const OPENALEX_KEY = process.env.OPENALEX_KEY || ''

async function fetchJSON(url, headers = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': `InLibrary/1.0 (mailto:${EMAIL})`, ...headers },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timeout)
  }
}

// Strip HTML / MathML tags that OpenAlex includes in some titles
function stripTags(str) {
  if (!str) return ''
  return str.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

// Reconstruct abstract from OpenAlex inverted index format
function reconstructAbstract(inv) {
  if (!inv) return ''
  try {
    const words = []
    for (const [word, positions] of Object.entries(inv)) {
      for (const pos of positions) words.push({ word, pos })
    }
    return words.sort((a, b) => a.pos - b.pos).map((w) => w.word).join(' ')
  } catch { return '' }
}

// Validate DOI format to prevent SSRF attacks.
// A valid DOI always starts with "10." followed by a registrant code, a slash,
// and a suffix containing allowed characters. This rejects anything that could
// be used to craft arbitrary URLs or target internal network resources.
const DOI_REGEX = /^10\.\d{4,9}\/[A-Za-z0-9_.;\-()/:]+$/
function isValidDOI(doi) {
  return typeof doi === 'string' && doi.length <= 256 && DOI_REGEX.test(doi)
}

// ─── GET /api/external/doi?doi= ───────────────────────────────────────────────
// Import article metadata from DOI via Crossref + Unpaywall
router.get('/doi', async (req, res) => {
  const doi = (req.query.doi || '').trim()
  if (!doi) return res.status(400).json({ message: 'Нужен DOI' })
  if (!isValidDOI(doi)) return res.status(400).json({ message: 'Некорректный формат DOI' })
  try {
    const crossref = await fetchJSON(
      `https://api.crossref.org/v1/works/${encodeURIComponent(doi)}?mailto=${EMAIL}`
    )
    const w = crossref.message
    const metadata = {
      title: w.title?.[0] || '',
      abstract: w.abstract?.replace(/<[^>]+>/g, '') || '',
      authors: (w.author || []).map((a) => ({
        name: `${a.given || ''} ${a.family || ''}`.trim(),
        affiliation: a.affiliation?.[0]?.name || '',
      })),
      year: w['published-print']?.['date-parts']?.[0]?.[0]
        || w['published-online']?.['date-parts']?.[0]?.[0]
        || null,
      journalName: w['container-title']?.[0] || '',
      issn: w.ISSN?.[0] || '',
      doi: w.DOI || doi,
      publisher: w.publisher || '',
      keywords: (w.subject || []).slice(0, 10),
      pages: w.page || '',
      volume: w.volume || '',
      issue: w.issue || '',
      url: w.URL || '',
      isOpenAccess: false,
      pdfUrl: '',
      citedBy: w['is-referenced-by-count'] || 0,
    }

    // Enrich with Unpaywall for OA PDF
    try {
      const oa = await fetchJSON(
        `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${EMAIL}`
      )
      if (oa.best_oa_location?.url_for_pdf) {
        metadata.pdfUrl = oa.best_oa_location.url_for_pdf
        metadata.isOpenAccess = true
      } else if (oa.best_oa_location?.url) {
        metadata.pdfUrl = oa.best_oa_location.url
        metadata.isOpenAccess = oa.is_oa || false
      }
    } catch { /* Unpaywall not critical */ }

    res.json(metadata)
  } catch (err) {
    res.status(404).json({ message: 'Статья не найдена по DOI. Проверьте правильность DOI.' })
  }
})

// ─── GET /api/external/search?q=&page=&perPage= ──────────────────────────────
// Search papers in OpenAlex
router.get('/search', async (req, res) => {
  const { q, page = 1, perPage = 10, filter = '' } = req.query
  if (!q || q.trim().length < 2) return res.status(400).json({ message: 'Нужен поисковый запрос' })

  try {
    const params = new URLSearchParams({
      search: q,
      'per-page': Math.min(Number(perPage), 25),
      page: Number(page),
      mailto: EMAIL,
      select: 'id,doi,title,authorships,publication_year,primary_location,open_access,cited_by_count,concepts,abstract_inverted_index',
    })
    if (OPENALEX_KEY) params.set('api_key', OPENALEX_KEY)
    if (filter) params.set('filter', filter)

    const data = await fetchJSON(`https://api.openalex.org/works?${params}`)

    const results = (data.results || []).map((w) => ({
      id: w.id,
      doi: w.doi?.replace('https://doi.org/', '') || null,
      title: stripTags(w.title || ''),
      authors: (w.authorships || []).slice(0, 5).map((a) => a.author?.display_name).filter(Boolean),
      year: w.publication_year,
      journal: stripTags(w.primary_location?.source?.display_name || ''),
      citedBy: w.cited_by_count || 0,
      isOpenAccess: w.open_access?.is_oa || false,
      oaUrl: w.open_access?.oa_url || null,
      isPdfUrl: w.open_access?.oa_url?.endsWith('.pdf') || w.open_access?.oa_url?.includes('arxiv.org/pdf') || false,
      abstract: reconstructAbstract(w.abstract_inverted_index),
      concepts: (w.concepts || []).slice(0, 4).map((c) => c.display_name),
    }))

    res.json({
      results,
      total: data.meta?.count || 0,
      page: Number(page),
      perPage: Number(perPage),
    })
  } catch (err) {
    res.status(500).json({ message: 'Ошибка поиска в OpenAlex' })
  }
})

// ─── GET /api/external/similar?doi= ─────────────────────────────────────────
// Get similar papers from Semantic Scholar
router.get('/similar', async (req, res) => {
  const { doi } = req.query
  if (!doi) return res.status(400).json({ message: 'Нужен DOI' })
  if (!isValidDOI(doi)) return res.status(400).json({ message: 'Некорректный формат DOI' })

  try {
    const recs = await fetchJSON(
      `https://api.semanticscholar.org/recommendations/v1/papers/forpaper/DOI:${encodeURIComponent(doi)}?fields=title,authors,year,isOpenAccess,openAccessPdf,citationCount&limit=8`
    )
    const papers = (recs.recommendedPapers || []).map((p) => ({
      paperId: p.paperId,
      title: p.title,
      authors: (p.authors || []).slice(0, 3).map((a) => a.name),
      year: p.year,
      isOpenAccess: p.isOpenAccess,
      pdfUrl: p.openAccessPdf?.url || null,
      citationCount: p.citationCount || 0,
    }))
    res.json(papers)
  } catch {
    // Fallback: try OpenAlex related works if Semantic Scholar fails
    try {
      const params = new URLSearchParams({
        filter: `doi:${doi}`,
        select: 'related_works,id',
        mailto: EMAIL,
      })
      const base = await fetchJSON(`https://api.openalex.org/works?${params}`)
      const relIds = base.results?.[0]?.related_works?.slice(0, 6) || []
      if (relIds.length === 0) return res.json([])

      const ids = relIds.join('|')
      const relParams = new URLSearchParams({
        filter: `id:${ids}`,
        select: 'id,doi,title,authorships,publication_year,open_access,cited_by_count',
        mailto: EMAIL,
      })
      const relData = await fetchJSON(`https://api.openalex.org/works?${relParams}`)
      const papers = (relData.results || []).map((w) => ({
        paperId: w.id,
        title: w.title,
        authors: (w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean),
        year: w.publication_year,
        isOpenAccess: w.open_access?.is_oa || false,
        pdfUrl: w.open_access?.oa_url || null,
        citationCount: w.cited_by_count || 0,
        doi: w.doi?.replace('https://doi.org/', '') || null,
      }))
      res.json(papers)
    } catch {
      res.json([])
    }
  }
})

// ─── GET /api/external/author?name= ─────────────────────────────────────────
// Search author in OpenAlex
router.get('/author', async (req, res) => {
  const { name } = req.query
  if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Нужно имя автора' })

  try {
    const params = new URLSearchParams({
      search: name,
      mailto: EMAIL,
      select: 'id,display_name,last_known_institutions,works_count,cited_by_count,x_concepts,orcid',
      'per-page': 5,
    })
    if (OPENALEX_KEY) params.set('api_key', OPENALEX_KEY)

    const data = await fetchJSON(`https://api.openalex.org/authors?${params}`)
    const authors = (data.results || []).map((a) => ({
      id: a.id,
      name: a.display_name,
      institution: a.last_known_institutions?.[0]?.display_name || '',
      worksCount: a.works_count || 0,
      citedByCount: a.cited_by_count || 0,
      orcid: a.orcid || '',
      concepts: (a.x_concepts || []).slice(0, 4).map((c) => c.display_name),
    }))
    res.json(authors)
  } catch (err) {
    res.status(500).json({ message: 'Ошибка поиска автора' })
  }
})

// ─── GET /api/external/oa?doi= ───────────────────────────────────────────────
// Quick OA check for a DOI via Unpaywall
router.get('/oa', async (req, res) => {
  const { doi } = req.query
  if (!doi) return res.status(400).json({ message: 'Нужен DOI' })
  if (!isValidDOI(doi)) return res.status(400).json({ message: 'Некорректный формат DOI' })
  try {
    const data = await fetchJSON(
      `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${EMAIL}`
    )
    res.json({
      isOpenAccess: data.is_oa || false,
      bestOaUrl: data.best_oa_location?.url_for_pdf || data.best_oa_location?.url || null,
      oaStatus: data.oa_status || 'closed',
    })
  } catch {
    res.json({ isOpenAccess: false, bestOaUrl: null, oaStatus: 'unknown' })
  }
})

export default router
