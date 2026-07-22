/**
 * Scholarly Ingestion Pipeline Orchestrator
 *
 * Flow: OpenAlex discover → Crossref reconcile → Unpaywall resolve → Download → Parse → Chunk → Embed → Qdrant
 *
 * Usage:
 *   node -e "import('./server/services/scholarly/ingest.js').then(m => m.runIngestion({query: 'machine learning', limit: 50}))"
 */

import ScholarlyWork from '../../models/ScholarlyWork.js'
import ScholarlyFulltext from '../../models/ScholarlyFulltext.js'
import ScholarlyChunk from '../../models/ScholarlyChunk.js'
import { searchWorks, fetchByTopic } from './openalex.js'
import { batchReconcile, checkRetraction } from './crossref.js'
import { batchResolveOA } from './unpaywall.js'
import { Op } from 'sequelize'
import { scholarlyDb as sequelize } from '../../config/scholarly-db.js'
import { ragFetch } from '../../utils/ragClient.js'

// ═══════════════════════════════════════════════
// Stage 1: Metadata Ingest from OpenAlex
// ═══════════════════════════════════════════════

export async function ingestFromSearch(query, opts = {}) {
  const { limit = 50, minCitations = 0, filter = '', startPage = 1 } = opts
  const perPage = Math.min(limit, 50)
  let imported = 0, skipped = 0, total = 0

  console.log(`[Ingest] Searching OpenAlex: "${query}" (limit=${limit}, page=${startPage})`)

  let page = startPage
  while (imported + skipped < limit) {
    const result = await searchWorks(query, { perPage, page, filter })
    if (!result.works.length) break
    total = result.totalCount

    for (const work of result.works) {
      if (imported + skipped >= limit) break
      const saved = await upsertWork(work)
      if (saved) imported++
      else skipped++
    }
    page++
    await new Promise(r => setTimeout(r, 200))
  }

  console.log(`[Ingest] Done: ${imported} imported, ${skipped} skipped (dedup), ${total} total available`)
  return { imported, skipped, total }
}

/**
 * Cursor-based sequential crawl — no search query, just filter + cursor
 * Crawls OpenAlex by citations descending, getting ALL articles matching filter
 */
export async function ingestByCursor(cursor = '*', opts = {}) {
  const { limit = 50, filter = 'cited_by_count:>10,type:article', sort = 'publication_year:desc' } = opts
  let imported = 0, skipped = 0

  console.log(`[Ingest] Cursor crawl (limit=${limit}, cursor=${cursor?.slice(0, 20)}...)`)

  const result = await searchWorks(null, { perPage: Math.min(limit, 200), cursor, filter, sort })
  if (!result.works.length) return { imported: 0, skipped: 0, nextCursor: null }

  for (const work of result.works) {
    if (imported + skipped >= limit) break
    const saved = await upsertWork(work)
    if (saved) imported++
    else skipped++
  }

  console.log(`[Ingest] Cursor: ${imported} imported, ${skipped} skipped, next=${result.nextCursor?.slice(0, 20) || 'end'}`)
  return { imported, skipped, nextCursor: result.nextCursor }
}

export async function ingestByTopic(topicId, opts = {}) {
  const { limit = 200, minCitations = 5 } = opts
  let imported = 0, skipped = 0
  let cursor = '*'

  console.log(`[Ingest] Fetching topic ${topicId} (limit=${limit}, minCitations=${minCitations})`)

  while (imported + skipped < limit) {
    const result = await fetchByTopic(topicId, { perPage: 50, cursor, minCitations })
    if (!result.works.length) break

    for (const work of result.works) {
      if (imported + skipped >= limit) break
      const saved = await upsertWork(work)
      if (saved) imported++
      else skipped++
    }

    cursor = result.nextCursor
    if (!cursor) break
    await new Promise(r => setTimeout(r, 200))
  }

  console.log(`[Ingest] Topic done: ${imported} imported, ${skipped} skipped`)
  return { imported, skipped }
}

async function upsertWork(workData) {
  // Dedup by DOI or OpenAlex ID
  const existing = await ScholarlyWork.findOne({
    where: {
      [Op.or]: [
        ...(workData.doi ? [{ doi: workData.doi }] : []),
        ...(workData.openalexId ? [{ openalexId: workData.openalexId }] : []),
      ],
    },
  })

  if (existing) {
    // Update if newer data
    if (workData.citedByCount > existing.citedByCount) {
      await existing.update({
        citedByCount: workData.citedByCount,
        oaStatus: workData.oaStatus || existing.oaStatus,
        lastSyncedAt: new Date(),
      })
    }
    return false // skipped (dedup)
  }

  await ScholarlyWork.create({
    ...workData,
    authors: JSON.stringify(workData.authors),
    institutions: JSON.stringify(workData.institutions),
    topics: JSON.stringify(workData.topics),
    ingestedAt: new Date(),
    lastSyncedAt: new Date(),
  })
  return true
}

// ═══════════════════════════════════════════════
// Stage 2: Crossref Reconciliation
// ═══════════════════════════════════════════════

export async function reconcileWithCrossref(batchSize = 50) {
  const works = await ScholarlyWork.findAll({
    where: { reconciliationStatus: 'pending', doi: { [Op.ne]: null } },
    attributes: ['id', 'doi', 'citedByCount'],
    limit: batchSize,
  })

  if (!works.length) {
    console.log('[Ingest] No works pending Crossref reconciliation')
    return { processed: 0 }
  }

  console.log(`[Ingest] Reconciling ${works.length} works with Crossref`)
  const results = await batchReconcile(works.map(w => ({ id: w.id, doi: w.doi, citedByCount: w.citedByCount })))

  let enriched = 0
  for (const r of results) {
    if (r.enrichment) {
      await ScholarlyWork.update(
        {
          crossrefDoi: r.enrichment.crossrefDoi,
          citedByCount: r.enrichment.citedByCount,
          reconciliationStatus: 'crossref_done',
        },
        { where: { id: r.id } }
      )
      enriched++
    } else {
      await ScholarlyWork.update(
        { reconciliationStatus: 'crossref_done' },
        { where: { id: r.id } }
      )
    }
  }

  console.log(`[Ingest] Crossref: ${enriched}/${works.length} enriched`)
  return { processed: works.length, enriched }
}

// ═══════════════════════════════════════════════
// Stage 3: Unpaywall OA Resolution
// ═══════════════════════════════════════════════

export async function resolveOpenAccess(batchSize = 50) {
  const works = await ScholarlyWork.findAll({
    where: { reconciliationStatus: 'crossref_done', doi: { [Op.ne]: null } },
    attributes: ['id', 'doi'],
    limit: batchSize,
  })

  if (!works.length) {
    console.log('[Ingest] No works pending Unpaywall resolution')
    return { processed: 0 }
  }

  console.log(`[Ingest] Resolving OA for ${works.length} works via Unpaywall`)
  const results = await batchResolveOA(works.map(w => ({ id: w.id, doi: w.doi })))

  let oaFound = 0
  for (const r of results) {
    const updates = {
      oaStatus: r.oa.oaStatus || 'closed',
      oaUrl: r.oa.oaUrl,
      oaPdfUrl: r.oa.pdfUrl,
      license: r.oa.license,
      reconciliationStatus: 'unpaywall_done',
    }
    if (r.oa.isOa) oaFound++
    await ScholarlyWork.update(updates, { where: { id: r.id } })
  }

  console.log(`[Ingest] Unpaywall: ${oaFound}/${works.length} open access`)
  return { processed: works.length, oaFound }
}

// ═══════════════════════════════════════════════
// Stage 4: Full-text Download (legal OA only)
// ═══════════════════════════════════════════════

// Browser-like headers to avoid publisher 403 blocks
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.8,*/*;q=0.7',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'identity',
  'Connection': 'keep-alive',
}

/**
 * Attempt to fetch a URL with browser-like headers
 * If HTML is returned, try to extract PDF link and follow it
 */
async function smartFetch(url, timeout = 30000) {
  const ac = new AbortController()
  const tm = setTimeout(() => ac.abort(), timeout)

  try {
    const resp = await fetch(url, {
      signal: ac.signal,
      headers: BROWSER_HEADERS,
      redirect: 'follow',
    })
    clearTimeout(tm)

    if (!resp.ok) {
      return { ok: false, error: `HTTP ${resp.status}`, resp: null, buffer: null }
    }

    const contentType = resp.headers.get('content-type') || ''

    // If we got a PDF directly — great
    if (contentType.includes('pdf') || url.endsWith('.pdf')) {
      const buffer = Buffer.from(await resp.arrayBuffer())
      return { ok: true, type: 'pdf', buffer, resp }
    }

    // If we got HTML — try to find PDF link inside
    if (contentType.includes('html')) {
      const html = await resp.text()

      // Look for PDF links in HTML
      const pdfPatterns = [
        /href="([^"]*\.pdf[^"]*)"/gi,
        /href="([^"]*\/pdf\/[^"]*)"/gi,
        /content="([^"]*\.pdf[^"]*)"[^>]*name="citation_pdf_url"/gi,
        /name="citation_pdf_url"[^>]*content="([^"]*)"/gi,
        /<meta[^>]*name="citation_pdf_url"[^>]*content="([^"]*)"/gi,
      ]

      let pdfUrl = null
      for (const pattern of pdfPatterns) {
        const match = pattern.exec(html)
        if (match?.[1]) {
          pdfUrl = match[1]
          // Make absolute URL if relative
          if (pdfUrl.startsWith('/')) {
            const base = new URL(url)
            pdfUrl = `${base.protocol}//${base.host}${pdfUrl}`
          }
          break
        }
      }

      if (pdfUrl) {
        // Follow the PDF link
        console.log(`[Download] Found PDF link in HTML: ${pdfUrl.slice(0, 80)}`)
        const ac2 = new AbortController()
        const tm2 = setTimeout(() => ac2.abort(), timeout)
        try {
          const pdfResp = await fetch(pdfUrl, { signal: ac2.signal, headers: BROWSER_HEADERS, redirect: 'follow' })
          clearTimeout(tm2)
          if (pdfResp.ok) {
            const buffer = Buffer.from(await pdfResp.arrayBuffer())
            return { ok: true, type: 'pdf', buffer, resp: pdfResp }
          }
        } catch { clearTimeout(tm2) }
      }

      // No PDF found — use HTML text as fulltext
      return { ok: true, type: 'html', buffer: Buffer.from(html), resp }
    }

    // XML or other
    if (contentType.includes('xml')) {
      const buffer = Buffer.from(await resp.arrayBuffer())
      return { ok: true, type: 'xml', buffer, resp }
    }

    // Unknown content type — try as text
    const buffer = Buffer.from(await resp.arrayBuffer())
    return { ok: true, type: 'unknown', buffer, resp }
  } catch (e) {
    clearTimeout(tm)
    return { ok: false, error: e.message, resp: null, buffer: null }
  }
}

export async function downloadFulltexts(batchSize = 10) {
  // Use raw SQL with LEFT JOIN to avoid loading thousands of IDs into memory
  const [rows] = await sequelize.query(`
    SELECT sw.id, sw.doi, sw.oaPdfUrl, sw.oaUrl, sw.license
    FROM scholarly_works sw
    LEFT JOIN scholarly_fulltexts sf ON sf.workId = sw.id
      AND sf.downloadStatus IN ('blocked_403','failed','landing_page_only','dead_link','waf_blocked','downloaded')
    WHERE sw.fulltextAvailable = 0
      AND (sw.oaPdfUrl IS NOT NULL OR sw.oaUrl IS NOT NULL)
      AND sw.reconciliationStatus IN ('unpaywall_done','fulltext_done')
      AND sf.id IS NULL
    LIMIT ${batchSize}
  `)

  const works = rows.map(r => ({ id: r.id, doi: r.doi, oaPdfUrl: r.oaPdfUrl, oaUrl: r.oaUrl, license: r.license }))

  if (!works.length) {
    console.log('[Ingest] No OA works pending download')
    return { processed: 0, downloaded: 0, failed: 0 }
  }

  console.log(`[Ingest] Downloading ${works.length} OA fulltexts`)
  let downloaded = 0
  let failed = 0

  for (const work of works) {
    try {
      const url = work.oaPdfUrl || work.oaUrl
      if (!url) continue

      // Check if already have fulltext
      const existing = await ScholarlyFulltext.findOne({ where: { workId: work.id } })
      if (existing && existing.downloadStatus === 'downloaded') continue

      console.log(`  [${work.id}] ${url.slice(0, 70)}...`)
      const result = await smartFetch(url)

      if (!result.ok) {
        // Try oaUrl as fallback if oaPdfUrl failed
        let fallbackResult = null
        if (work.oaUrl && work.oaUrl !== url) {
          console.log(`  [${work.id}] Trying fallback: ${work.oaUrl.slice(0, 70)}...`)
          fallbackResult = await smartFetch(work.oaUrl)
        }

        const finalResult = fallbackResult?.ok ? fallbackResult : result
        if (!finalResult.ok) {
          await ScholarlyFulltext.upsert({
            workId: work.id,
            doi: work.doi,
            sourceUrl: url,
            downloadStatus: 'failed',
            parseError: result.error,
          })
          failed++
          continue
        }
        // Use fallback result
        Object.assign(result, finalResult)
      }

      const fulltextSourceType = result.type === 'pdf' ? 'pdf' : result.type === 'xml' ? 'xml' : 'html'

      // Extract text
      let rawText = ''
      let parsedSections = []
      if (fulltextSourceType === 'pdf') {
        // Use PyMuPDF via rag-service for real PDF text extraction
        try {
          const formData = new FormData()
          formData.append('file', new Blob([result.buffer], { type: 'application/pdf' }), 'document.pdf')
          const parseAc = new AbortController()
          const parseTm = setTimeout(() => parseAc.abort(), 120000)
          const parseResp = await ragFetch('/api/rag/extract-pdf', {
            method: 'POST',
            body: formData,
            signal: parseAc.signal,
          })
          clearTimeout(parseTm)

          if (parseResp.ok) {
            const parseData = await parseResp.json()
            if (parseData.success && parseData.text) {
              rawText = parseData.text
              parsedSections = parseData.sections || []
              console.log(`  [${work.id}] PyMuPDF: ${parseData.word_count} words, ${parsedSections.length} sections`)
            } else {
              console.log(`  [${work.id}] PyMuPDF: no text extracted`)
            }
          } else {
            console.log(`  [${work.id}] PyMuPDF failed: HTTP ${parseResp.status}`)
          }
        } catch (e) {
          console.log(`  [${work.id}] PyMuPDF error: ${e.message}`)
        }

        // Fallback: basic text extraction if PyMuPDF failed
        if (!rawText) {
          rawText = result.buffer.toString('utf-8').replace(/[^\x20-\x7E\u0400-\u04FF\u0600-\u06FF\u0080-\u024F\s.,;:!?()[\]{}"'-]/g, ' ')
          rawText = rawText.replace(/\s+/g, ' ').trim()
        }
      } else {
        rawText = result.buffer.toString('utf-8')
        rawText = rawText.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim()
      }

      // Quality filter: reject HTML shells, Cloudflare, JS garbage, PDF binary
      const isGarbage = /leastFactor|<script.*function\s*\(|<head>.*<meta.*robots/i.test(rawText.slice(0, 2000))
        || (rawText.startsWith('%PDF-'))
        || (rawText.startsWith('<!DOCTYPE') && rawText.split(/\s+/).length < 300)
      if (isGarbage) rawText = ''

      if (rawText.length < 500 || rawText.split(/\s+/).length < 100) {
        // Too short or garbage
        await ScholarlyFulltext.upsert({
          workId: work.id,
          doi: work.doi,
          sourceUrl: url,
          fulltextSourceType,
          licenseInfo: work.license,
          downloadStatus: 'downloaded',
          parseStatus: 'failed',
          parseError: 'Extracted text too short (< 200 chars)',
          downloadedAt: new Date(),
        })
        continue
      }

      // Section detection: use PyMuPDF sections if available, otherwise regex
      const sectionMap = parsedSections.length > 0 ? parsedSections : detectSections(rawText)

      await ScholarlyFulltext.upsert({
        workId: work.id,
        doi: work.doi,
        sourceUrl: url,
        fulltextSourceType,
        licenseInfo: work.license,
        downloadStatus: 'downloaded',
        parseStatus: 'parsed',
        rawText,
        sectionMap: JSON.stringify(sectionMap),
        wordCount: rawText.split(/\s+/).length,
        language: detectLanguage(rawText),
        downloadedAt: new Date(),
        parsedAt: new Date(),
      })

      await ScholarlyWork.update(
        {
          fulltextAvailable: true,
          evidenceLevel: 'fulltext',
          reconciliationStatus: 'fulltext_done',
        },
        { where: { id: work.id } }
      )

      downloaded++
      await new Promise(r => setTimeout(r, 1000)) // polite delay
    } catch (e) {
      await ScholarlyFulltext.upsert({
        workId: work.id,
        doi: work.doi,
        downloadStatus: 'failed',
        parseError: e.message,
      })
    }
  }

  console.log(`[Ingest] Downloaded: ${downloaded}/${works.length}`)
  return { processed: works.length, downloaded }
}

function detectSections(text) {
  const sections = []
  const patterns = [
    { re: /\b(abstract|аннотация|annotatsiya)\b/i, type: 'abstract' },
    { re: /\b(introduction|введение|kirish)\b/i, type: 'introduction' },
    { re: /\b(methods?|methodology|методы|методология)\b/i, type: 'methods' },
    { re: /\b(results?|результаты|natijalar)\b/i, type: 'results' },
    { re: /\b(discussion|обсуждение|muhokama)\b/i, type: 'discussion' },
    { re: /\b(conclusion|заключение|xulosa)\b/i, type: 'conclusion' },
    { re: /\b(references|литература|adabiyotlar)\b/i, type: 'references' },
  ]
  for (const p of patterns) {
    const match = text.match(p.re)
    if (match) {
      sections.push({ type: p.type, offset: match.index, title: match[0] })
    }
  }
  return sections.sort((a, b) => a.offset - b.offset)
}

function detectLanguage(text) {
  const sample = text.slice(0, 500)
  const cyrillic = (sample.match(/[а-яёА-ЯЁ]/g) || []).length
  const latin = (sample.match(/[a-zA-Z]/g) || []).length
  if (cyrillic > latin * 2) return 'ru'
  if (latin > cyrillic * 2) return 'en'
  return 'mixed'
}

// ═══════════════════════════════════════════════
// Stage 5-7: Chunking + Embedding via RAG service
// ═══════════════════════════════════════════════

export async function indexToQdrant(batchSize = 20) {
  // Index scholarly chunks into ISOLATED collection (inlibrary_scholarly)
  // Uses /api/rag/scholarly-index endpoint with full payload
  const chunks = await ScholarlyChunk.findAll({
    where: { qdrantPointId: null, tokenCount: { [Op.gte]: 50 } },
    include: [{ model: ScholarlyWork, attributes: ['id', 'title', 'doi', 'openalexId', 'authors', 'sourceName', 'publicationYear', 'sourceOrigin'] }],
    limit: batchSize * 50, // chunks are small, batch more
  })

  if (!chunks.length) {
    console.log('[Ingest] No chunks pending Qdrant indexing')
    return { processed: 0, indexed: 0 }
  }

  console.log(`[Ingest] Indexing ${chunks.length} chunks to Qdrant (inlibrary_scholarly)`)

  // Send in batches of 50
  const BATCH = 50
  let indexed = 0
  const workIds = new Set()

  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH)
    const payload = batch.map(c => {
      const work = c.ScholarlyWork || {}
      return {
        text: c.chunkText,
        work_id: c.workId,
        doi: work.doi || '',
        openalex_id: work.openalexId || '',
        chunk_type: c.chunkType || 'other',
        section_title: c.sectionTitle || '',
        evidence_level: c.evidenceLevel || 'fulltext',
        source_origin: c.sourceOrigin || work.sourceOrigin || 'openalex',
        language: c.language || 'en',
        publication_year: work.publicationYear,
        source_name: work.sourceName || '',
        title: work.title || '',
        authors: (() => { try { const a = JSON.parse(work.authors || '[]'); return Array.isArray(a) ? a.map(x => x.name || '').join(', ') : String(work.authors || '') } catch { return String(work.authors || '') } })(),
      }
    })

    try {
      const ac = new AbortController()
      const tm = setTimeout(() => ac.abort(), 120000)
      const resp = await ragFetch('/api/rag/scholarly-index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chunks: payload }),
        signal: ac.signal,
      })
      clearTimeout(tm)

      if (resp.ok) {
        const data = await resp.json()
        indexed += data.indexed || 0
        // Mark chunks as indexed
        const ids = batch.map(c => c.id)
        await ScholarlyChunk.update({ qdrantPointId: 'indexed' }, { where: { id: { [Op.in]: ids } } })
        batch.forEach(c => workIds.add(c.workId))
        process.stdout.write(`  [${i + batch.length}/${chunks.length}] +${data.indexed}\n`)
      } else {
        console.error(`  Batch ${i}-${i + batch.length} failed: HTTP ${resp.status}`)
      }
    } catch (e) {
      console.error(`  Batch ${i} error: ${e.message}`)
    }
  }

  // Mark works as complete
  if (workIds.size > 0) {
    await ScholarlyWork.update(
      { reconciliationStatus: 'complete' },
      { where: { id: { [Op.in]: [...workIds] } } }
    )
  }

  console.log(`[Ingest] Qdrant indexed: ${indexed}/${chunks.length} chunks from ${workIds.size} works`)
  return { processed: chunks.length, indexed }
}

// ═══════════════════════════════════════════════
// Full Pipeline Runner
// ═══════════════════════════════════════════════

export async function runIngestion(opts = {}) {
  const { query, topicId, limit = 50, minCitations = 0 } = opts

  console.log('═'.repeat(50))
  console.log('  Scholarly Ingestion Pipeline')
  console.log('  ' + new Date().toISOString())
  console.log('═'.repeat(50))

  // Stage 1: Metadata ingest
  if (query) {
    await ingestFromSearch(query, { limit, minCitations })
  } else if (topicId) {
    await ingestByTopic(topicId, { limit, minCitations })
  }

  // Stage 2: Crossref reconciliation
  await reconcileWithCrossref(limit)

  // Stage 3: Unpaywall OA resolution
  await resolveOpenAccess(limit)

  // Stage 4: Full-text download
  await downloadFulltexts(Math.min(limit, 10))

  // Stage 5-7: Chunking + Qdrant
  await indexToQdrant(20)

  // Summary
  const stats = {
    totalWorks: await ScholarlyWork.count(),
    withDoi: await ScholarlyWork.count({ where: { doi: { [Op.ne]: null } } }),
    withFulltext: await ScholarlyWork.count({ where: { fulltextAvailable: true } }),
    complete: await ScholarlyWork.count({ where: { reconciliationStatus: 'complete' } }),
    byOrigin: {
      openalex: await ScholarlyWork.count({ where: { sourceOrigin: 'openalex' } }),
      crossref: await ScholarlyWork.count({ where: { sourceOrigin: 'crossref' } }),
      local: await ScholarlyWork.count({ where: { sourceOrigin: 'local' } }),
    },
    byEvidence: {
      metadata_only: await ScholarlyWork.count({ where: { evidenceLevel: 'metadata_only' } }),
      abstract_only: await ScholarlyWork.count({ where: { evidenceLevel: 'abstract_only' } }),
      fulltext: await ScholarlyWork.count({ where: { evidenceLevel: 'fulltext' } }),
    },
  }

  console.log('\n  Pipeline Stats:')
  console.log('  Total works:', stats.totalWorks)
  console.log('  With DOI:', stats.withDoi)
  console.log('  With fulltext:', stats.withFulltext)
  console.log('  Complete:', stats.complete)
  console.log('  By origin:', JSON.stringify(stats.byOrigin))
  console.log('  By evidence:', JSON.stringify(stats.byEvidence))
  console.log('═'.repeat(50))

  return stats
}

export default { runIngestion, ingestFromSearch, ingestByTopic, reconcileWithCrossref, resolveOpenAccess, downloadFulltexts, indexToQdrant }
