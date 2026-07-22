/**
 * OpenAlex Ingestion Service
 * Handles metadata discovery and batch import from OpenAlex API
 */

const OA_BASE = 'https://api.openalex.org'
const EMAIL = process.env.CONTACT_EMAIL || 'admin@inlibrary.uz'
const USER_AGENT = `InLibrary/2.0 (mailto:${EMAIL})`
const RATE_LIMIT_MS = 200 // OpenAlex polite pool: 10 req/s with mailto

/**
 * Search OpenAlex for works matching a query
 * @param {string} query - Search query (English preferred)
 * @param {object} opts - {perPage, page, filter, sort}
 * @returns {Promise<{works: Array, totalCount: number, nextCursor: string}>}
 */
export async function searchWorks(query, opts = {}) {
  const { perPage = 25, page = 1, filter = '', sort = 'cited_by_count:desc', cursor = null } = opts
  const params = new URLSearchParams({
    'per-page': String(perPage),
    mailto: EMAIL,
    select: 'id,doi,title,authorships,publication_year,primary_location,cited_by_count,type,language,open_access,abstract_inverted_index,topics',
  })
  if (query) params.set('search', query)
  if (filter) params.set('filter', filter)
  if (sort) params.set('sort', sort)
  if (cursor) params.set('cursor', cursor)
  else params.set('page', String(page))

  const resp = await fetchWithRetry(`${OA_BASE}/works?${params}`)
  if (!resp.ok) throw new Error(`OpenAlex search failed: ${resp.status}`)

  const data = await resp.json()
  return {
    works: (data.results || []).map(normalizeWork),
    totalCount: data.meta?.count || 0,
    nextCursor: data.meta?.next_cursor || null,
  }
}

/**
 * Get a single work by OpenAlex ID or DOI
 */
export async function getWork(idOrDoi) {
  const path = idOrDoi.startsWith('10.') ? `doi:${idOrDoi}` : idOrDoi
  const params = new URLSearchParams({ mailto: EMAIL, select: 'id,doi,title,authorships,publication_year,primary_location,cited_by_count,type,language,open_access,abstract_inverted_index,topics' })
  const resp = await fetchWithRetry(`${OA_BASE}/works/${encodeURIComponent(path)}?${params}`)
  if (!resp.ok) return null
  return normalizeWork(await resp.json())
}

/**
 * Batch fetch works by topic/concept for a domain
 * Used for initial corpus building
 */
export async function fetchByTopic(topicId, opts = {}) {
  const { perPage = 50, cursor = '*', minCitations = 5 } = opts
  const filter = `topics.id:${topicId},cited_by_count:>${minCitations}`
  const params = new URLSearchParams({
    filter,
    'per-page': String(perPage),
    cursor,
    mailto: EMAIL,
    sort: 'cited_by_count:desc',
    select: 'id,doi,title,authorships,publication_year,primary_location,cited_by_count,type,language,open_access,abstract_inverted_index,topics',
  })

  const resp = await fetchWithRetry(`${OA_BASE}/works?${params}`)
  if (!resp.ok) throw new Error(`OpenAlex topic fetch failed: ${resp.status}`)

  const data = await resp.json()
  return {
    works: (data.results || []).map(normalizeWork),
    totalCount: data.meta?.count || 0,
    nextCursor: data.meta?.next_cursor || null,
  }
}

/**
 * Reconstruct abstract from inverted index
 */
function reconstructAbstract(invertedIndex) {
  if (!invertedIndex) return ''
  const words = []
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) words.push({ word, pos })
  }
  return words.sort((a, b) => a.pos - b.pos).map(w => w.word).join(' ')
}

/**
 * Normalize an OpenAlex work to our schema
 */
function normalizeWork(w) {
  const abstract = reconstructAbstract(w.abstract_inverted_index)
  const authors = (w.authorships || []).map(a => ({
    name: a.author?.display_name || '',
    orcid: a.author?.orcid || null,
    affiliation: a.institutions?.[0]?.display_name || '',
  }))
  const institutions = [...new Map(
    (w.authorships || []).flatMap(a =>
      (a.institutions || []).map(inst => [inst.id, { name: inst.display_name, country: inst.country_code, rorId: inst.ror }])
    )
  ).values()]
  const topics = (w.topics || []).map(t => ({ name: t.display_name, score: t.score, domain: t.domain?.display_name }))

  return {
    openalexId: w.id?.replace('https://openalex.org/', '') || null,
    doi: w.doi?.replace('https://doi.org/', '') || null,
    title: (w.title || '').replace(/<[^>]+>/g, ''),
    abstract,
    publicationYear: w.publication_year || null,
    type: w.type || 'article',
    language: w.language || null,
    sourceName: w.primary_location?.source?.display_name || '',
    sourceIssn: w.primary_location?.source?.issn_l || null,
    authors,
    institutions,
    topics,
    citedByCount: w.cited_by_count || 0,
    oaStatus: w.open_access?.oa_status || 'unknown',
    oaUrl: w.open_access?.oa_url || null,
    sourceOrigin: 'openalex',
    evidenceLevel: abstract ? 'abstract_only' : 'metadata_only',
    metadataQualityScore: computeQualityScore(w, abstract),
  }
}

/**
 * Compute metadata quality score (0-1)
 */
function computeQualityScore(w, abstract) {
  let score = 0
  if (w.title) score += 0.2
  if (w.doi) score += 0.2
  if (abstract && abstract.length > 50) score += 0.2
  if (w.authorships?.length > 0) score += 0.15
  if (w.publication_year) score += 0.1
  if (w.primary_location?.source?.display_name) score += 0.1
  if (w.cited_by_count > 0) score += 0.05
  return Math.min(1, score)
}

/**
 * Fetch with retry and rate limiting
 */
async function fetchWithRetry(url, opts = {}, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const ac = new AbortController()
      const tm = setTimeout(() => ac.abort(), 15000)
      const resp = await fetch(url, {
        ...opts,
        signal: ac.signal,
        headers: { 'User-Agent': USER_AGENT, ...opts.headers },
      })
      clearTimeout(tm)

      if (resp.status === 429) {
        // Rate limited — wait and retry
        const wait = parseInt(resp.headers.get('retry-after') || '2') * 1000
        await new Promise(r => setTimeout(r, wait))
        continue
      }
      return resp
    } catch (e) {
      if (i === retries) throw e
      await new Promise(r => setTimeout(r, RATE_LIMIT_MS * (i + 1)))
    }
  }
}

export default { searchWorks, getWork, fetchByTopic }
