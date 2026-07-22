/**
 * Unpaywall OA Resolution Service
 * Legal open-access URL resolution only
 */

const UPW_BASE = 'https://api.unpaywall.org/v2'
const EMAIL = process.env.CONTACT_EMAIL || 'admin@inlibrary.uz'

/**
 * Resolve OA availability for a DOI
 * @returns {Promise<{isOa: boolean, oaStatus: string, oaUrl: string|null, pdfUrl: string|null, license: string|null, host: string|null}>}
 */
export async function resolveOA(doi) {
  const result = { isOa: false, oaStatus: 'closed', oaUrl: null, pdfUrl: null, license: null, host: null }
  if (!doi) return result

  const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//i, '').trim()
  try {
    const ac = new AbortController()
    const tm = setTimeout(() => ac.abort(), 5000)
    const resp = await fetch(`${UPW_BASE}/${encodeURIComponent(cleanDoi)}?email=${EMAIL}`, {
      signal: ac.signal,
      headers: { 'User-Agent': `InLibrary/2.0 (mailto:${EMAIL})` },
    })
    clearTimeout(tm)
    if (!resp.ok) return result

    const data = await resp.json()
    result.isOa = data.is_oa || false
    result.oaStatus = data.oa_status || 'closed'

    const best = data.best_oa_location
    if (best) {
      result.pdfUrl = best.url_for_pdf || null
      result.oaUrl = best.url || best.url_for_landing_page || null
      result.license = best.license || null
      result.host = best.host_type || null // publisher, repository
    }

    return result
  } catch {
    return result
  }
}

/**
 * Batch resolve OA for multiple DOIs
 * @param {Array<{id: number, doi: string}>} works
 * @returns {Promise<Array<{id: number, oa: object}>>}
 */
export async function batchResolveOA(works) {
  const results = []
  for (const work of works) {
    if (!work.doi) {
      results.push({ id: work.id, oa: { isOa: false, oaStatus: 'closed' } })
      continue
    }
    const oa = await resolveOA(work.doi)
    results.push({ id: work.id, oa })
    // Rate limit: ~100k/day ≈ 1.1/s, be conservative
    await new Promise(r => setTimeout(r, 200))
  }
  return results
}

export default { resolveOA, batchResolveOA }
