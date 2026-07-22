import { Router } from 'express'
import { auth } from '../middleware/auth.js'
import ScholarlyWork from '../models/ScholarlyWork.js'
import ScholarlyFulltext from '../models/ScholarlyFulltext.js'
import RetrievalEvent from '../models/RetrievalEvent.js'
import { Op } from 'sequelize'

const router = Router()

// ═══════════════════════════════════════════════
// Admin: Trigger ingestion
// ═══════════════════════════════════════════════

router.post('/ingest', auth, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Только для администраторов' })

  const { query, topicId, limit = 50 } = req.body
  if (!query && !topicId) return res.status(400).json({ message: 'Укажите query или topicId' })

  try {
    // Dynamic import to avoid circular deps
    const { runIngestion } = await import('../services/scholarly/ingest.js')
    const stats = await runIngestion({ query, topicId, limit })
    res.json({ status: 'ok', stats })
  } catch (e) {
    console.error('[Scholarly] Ingestion error:', e.message)
    res.status(500).json({ message: 'Ошибка при ingestion', error: e.message })
  }
})

// ═══════════════════════════════════════════════
// Admin: Pipeline status
// ═══════════════════════════════════════════════

router.get('/stats', auth, async (req, res) => {
  if (!['admin', 'superadmin'].includes(req.user.role)) return res.status(403).json({ message: 'Доступ запрещён' })

  try {
    const stats = {
      totalWorks: await ScholarlyWork.count(),
      byStatus: {
        pending: await ScholarlyWork.count({ where: { reconciliationStatus: 'pending' } }),
        crossref_done: await ScholarlyWork.count({ where: { reconciliationStatus: 'crossref_done' } }),
        unpaywall_done: await ScholarlyWork.count({ where: { reconciliationStatus: 'unpaywall_done' } }),
        fulltext_done: await ScholarlyWork.count({ where: { reconciliationStatus: 'fulltext_done' } }),
        complete: await ScholarlyWork.count({ where: { reconciliationStatus: 'complete' } }),
      },
      byEvidence: {
        metadata_only: await ScholarlyWork.count({ where: { evidenceLevel: 'metadata_only' } }),
        abstract_only: await ScholarlyWork.count({ where: { evidenceLevel: 'abstract_only' } }),
        fulltext: await ScholarlyWork.count({ where: { evidenceLevel: 'fulltext' } }),
      },
      byOrigin: {
        openalex: await ScholarlyWork.count({ where: { sourceOrigin: 'openalex' } }),
        crossref: await ScholarlyWork.count({ where: { sourceOrigin: 'crossref' } }),
        local: await ScholarlyWork.count({ where: { sourceOrigin: 'local' } }),
      },
      fulltexts: {
        total: await ScholarlyFulltext.count(),
        downloaded: await ScholarlyFulltext.count({ where: { downloadStatus: 'downloaded' } }),
        parsed: await ScholarlyFulltext.count({ where: { parseStatus: 'parsed' } }),
        failed: await ScholarlyFulltext.count({ where: { downloadStatus: 'failed' } }),
      },
      retrievalEvents: await RetrievalEvent.count(),
    }
    res.json(stats)
  } catch (e) {
    res.status(500).json({ message: 'Ошибка', error: e.message })
  }
})

// ═══════════════════════════════════════════════
// Search scholarly works (for RAG integration)
// ═══════════════════════════════════════════════

router.get('/search', auth, async (req, res) => {
  try {
    const { q, limit = 10, evidence, origin } = req.query
    if (!q || q.length < 2) return res.json({ works: [] })

    const where = {}
    if (evidence) where.evidenceLevel = evidence
    if (origin) where.sourceOrigin = origin

    const works = await ScholarlyWork.findAll({
      where: {
        ...where,
        title: { [Op.like]: `%${q}%` },
      },
      attributes: ['id', 'title', 'doi', 'authors', 'publicationYear', 'sourceName', 'citedByCount', 'oaStatus', 'evidenceLevel', 'sourceOrigin'],
      order: [['citedByCount', 'DESC']],
      limit: parseInt(limit),
    })

    res.json({
      works: works.map(w => ({
        ...w.toJSON(),
        authors: JSON.parse(w.authors || '[]'),
      })),
    })
  } catch (e) {
    res.status(500).json({ message: 'Ошибка поиска' })
  }
})

// ═══════════════════════════════════════════════
// Admin: Run pipeline stages manually
// ═══════════════════════════════════════════════

router.post('/reconcile', auth, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Доступ запрещён' })
  try {
    const { reconcileWithCrossref } = await import('../services/scholarly/ingest.js')
    const result = await reconcileWithCrossref(req.body.limit || 50)
    res.json({ status: 'ok', ...result })
  } catch (e) {
    res.status(500).json({ message: 'Ошибка', error: e.message })
  }
})

router.post('/resolve-oa', auth, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Доступ запрещён' })
  try {
    const { resolveOpenAccess } = await import('../services/scholarly/ingest.js')
    const result = await resolveOpenAccess(req.body.limit || 50)
    res.json({ status: 'ok', ...result })
  } catch (e) {
    res.status(500).json({ message: 'Ошибка', error: e.message })
  }
})

router.post('/download', auth, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Доступ запрещён' })
  try {
    const { downloadFulltexts } = await import('../services/scholarly/ingest.js')
    const result = await downloadFulltexts(req.body.limit || 10)
    res.json({ status: 'ok', ...result })
  } catch (e) {
    res.status(500).json({ message: 'Ошибка', error: e.message })
  }
})

router.post('/index-qdrant', auth, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Доступ запрещён' })
  try {
    const { indexToQdrant } = await import('../services/scholarly/ingest.js')
    const result = await indexToQdrant(req.body.limit || 20)
    res.json({ status: 'ok', ...result })
  } catch (e) {
    res.status(500).json({ message: 'Ошибка', error: e.message })
  }
})

export default router
