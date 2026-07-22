/**
 * Crossref Reconciliation Service
 * DOI validation, metadata enrichment, retraction detection
 */

const CR_BASE = 'https://api.crossref.org/v1'
const EMAIL = process.env.CONTACT_EMAIL || 'admin@inlibrary.uz'
const USER_AGENT = `InLibrary/2.0 (mailto:${EMAIL})`

/**
 * Look up a DOI in Crossref
 * @returns {Promise<object|null>} Normalized crossref metadata or null
 */
export async function lookupDoi(doi) {
  if (!doi) return null
  const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//i, '').trim()
  try {
    const ac = new AbortController()
    const tm = setTimeout(() => ac.abort(), 8000)
    const resp = await fetch(`${CR_BASE}/works/${encodeURIComponent(cleanDoi)}?mailto=${EMAIL}`, {
      signal: ac.signal,
      headers: { 'User-Agent': USER_AGENT },
    })
    clearTimeout(tm)
    if (!resp.ok) return null

    const data = await resp.json()
    const w = data.message
    return normalizeCrossrefWork(w, cleanDoi)
  } catch {
    return null
  }
}

/**
 * Check retraction status for a DOI
 * @returns {Promise<{retracted: boolean, corrections: Array, concerns: Array}>}
 */
export async function checkRetraction(doi) {
  const result = { retracted: false, corrections: [], concerns: [] }
  if (!doi) return result

  const data = await lookupDoi(doi)
  if (!data) return result

  // Check update-to field
  if (data._raw?.['update-to']) {
    for (const upd of data._raw['update-to']) {
      if (upd.type === 'retraction') {
        result.retracted = true
      } else if (upd.type === 'correction') {
        result.corrections.push(upd.DOI || '')
      } else if (upd.type === 'expression-of-concern') {
        result.concerns.push(upd.DOI || '')
      }
    }
  }
  // Check if the work itself is a retraction notice
  if (data._raw?.type === 'retraction' || data._raw?.subtype === 'retraction') {
    result.retracted = true
  }
  // Check title for RETRACTED marker
  if (/RETRACTED/i.test(data.title || '')) {
    result.retracted = true
  }

  return result
}

/**
 * Batch reconcile — enrich ScholarlyWork records with Crossref data
 * @param {Array<{doi: string, id: number}>} works
 * @returns {Promise<Array<{id: number, enrichment: object}>>}
 */
export async function batchReconcile(works) {
  const results = []
  for (const work of works) {
    if (!work.doi) {
      results.push({ id: work.id, enrichment: null, error: 'no_doi' })
      continue
    }
    try {
      const data = await lookupDoi(work.doi)
      if (data) {
        results.push({
          id: work.id,
          enrichment: {
            crossrefDoi: data.doi,
            title: data.title, // Can be used for title correction
            publicationYear: data.publicationYear,
            sourceName: data.sourceName,
            citedByCount: Math.max(work.citedByCount || 0, data.citedByCount || 0),
            type: data.type,
          },
        })
      } else {
        results.push({ id: work.id, enrichment: null, error: 'not_found' })
      }
      // Rate limit: 50 req/s with polite pool
      await new Promise(r => setTimeout(r, 100))
    } catch (e) {
      results.push({ id: work.id, enrichment: null, error: e.message })
    }
  }
  return results
}

function normalizeCrossrefWork(w, doi) {
  if (!w) return null
  return {
    doi: w.DOI || doi,
    title: w.title?.[0] || '',
    publicationYear: w['published-print']?.['date-parts']?.[0]?.[0] || w['published-online']?.['date-parts']?.[0]?.[0] || null,
    sourceName: w['container-title']?.[0] || '',
    sourceIssn: w.ISSN?.[0] || null,
    authors: (w.author || []).map(a => ({
      name: `${a.given || ''} ${a.family || ''}`.trim(),
      orcid: a.ORCID || null,
      affiliation: a.affiliation?.[0]?.name || '',
    })),
    citedByCount: w['is-referenced-by-count'] || 0,
    type: w.type || 'article',
    _raw: w, // Keep raw for retraction checks
  }
}

export default { lookupDoi, checkRetraction, batchReconcile }
