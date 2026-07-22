import { Router } from 'express'
import { Op, fn, col, literal } from 'sequelize'
import { auth, admin } from '../middleware/auth.js'
import { getUserTier, getAiDailyLimit } from '../utils/planLimits.js'
import { quotaForTier } from '../utils/usageTracker.js'
import UsageLog from '../models/UsageLog.js'
import User from '../models/User.js'

const router = Router()

/**
 * GET /api/usage/today — sum of tokens used by the current user today.
 * Response: { tier, quotaTokens, tokensInToday, tokensOutToday, tokensTodayTotal, requestsToday, remaining }
 */
router.get('/today', auth, async (req, res) => {
  try {
    const tier = getUserTier(req.user)
    const quota = quotaForTier(tier)
    const reqQuota = getAiDailyLimit(req.user)
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const row = await UsageLog.findOne({
      where: {
        userId: req.user.id,
        createdAt: { [Op.gte]: startOfDay },
      },
      attributes: [
        [fn('SUM', col('tokensIn')),  'tokensIn'],
        [fn('SUM', col('tokensOut')), 'tokensOut'],
        [fn('COUNT', col('id')),      'requests'],
        [fn('SUM', col('costCents')), 'costCents'],
      ],
      raw: true,
    })

    const tokensIn  = parseInt(row?.tokensIn  || 0, 10)
    const tokensOut = parseInt(row?.tokensOut || 0, 10)
    const requests  = parseInt(row?.requests  || 0, 10)
    const costCents = parseInt(row?.costCents || 0, 10)
    const total = tokensIn + tokensOut

    res.json({
      tier,
      quotaTokens: quota === Infinity ? null : quota,
      tokensInToday: tokensIn,
      tokensOutToday: tokensOut,
      tokensTodayTotal: total,
      requestsToday: requests,
      requestsQuota: reqQuota === Infinity ? null : reqQuota,
      requestsRemaining: reqQuota === Infinity ? null : Math.max(0, reqQuota - requests),
      costCentsToday: costCents,
      remaining: quota === Infinity ? null : Math.max(0, quota - total),
    })
  } catch (e) {
    console.error('[usage/today] error:', e?.message)
    res.status(500).json({ message: 'Не удалось получить данные о расходе' })
  }
})

// GET /api/usage/admin/overview — platform-wide AI load (admin): requests/tokens today + 7d + daily.
router.get('/admin/overview', auth, admin, async (req, res) => {
  try {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0)
    const week = new Date(Date.now() - 7 * 24 * 3600 * 1000)
    const agg = async (whereClause) => {
      const r = await UsageLog.findOne({ attributes: [
        [fn('COUNT', col('id')), 'requests'],
        [fn('COALESCE', fn('SUM', col('tokensIn')), 0), 'tokensIn'],
        [fn('COALESCE', fn('SUM', col('tokensOut')), 0), 'tokensOut'],
        [fn('COALESCE', fn('SUM', col('costCents')), 0), 'costCents'],
        [fn('COALESCE', fn('AVG', col('tookMs')), 0), 'avgMs'],
        [fn('COUNT', fn('DISTINCT', col('userId'))), 'users'],
      ], where: whereClause, raw: true }) || {}
      const ti = +r.tokensIn || 0, to = +r.tokensOut || 0
      return { requests: +r.requests || 0, tokensIn: ti, tokensOut: to, tokens: ti + to,
        costCents: +r.costCents || 0, avgMs: Math.round(+r.avgMs || 0), users: +r.users || 0 }
    }
    const today = await agg({ createdAt: { [Op.gte]: startOfDay } })
    const last7d = await agg({ createdAt: { [Op.gte]: week } })
    const dailyRows = await UsageLog.findAll({
      attributes: [[fn('DATE', col('createdAt')), 'd'], [fn('COUNT', col('id')), 'requests'],
        [fn('COALESCE', fn('SUM', literal('tokensIn + tokensOut')), 0), 'tokens']],
      where: { createdAt: { [Op.gte]: week } }, group: [literal('DATE(createdAt)')], order: [literal('DATE(createdAt)')], raw: true,
    })
    const epRows = await UsageLog.findAll({
      attributes: ['endpoint', [fn('COUNT', col('id')), 'requests']],
      where: { createdAt: { [Op.gte]: week } }, group: ['endpoint'], order: [[fn('COUNT', col('id')), 'DESC']], limit: 6, raw: true,
    })
    // Кто сколько: топ пользователей по нагрузке за 7д.
    const topRows = await UsageLog.findAll({
      attributes: [
        'userId',
        [fn('COUNT', col('id')), 'requests'],
        [fn('COALESCE', fn('SUM', literal('tokensIn + tokensOut')), 0), 'tokens'],
        [fn('COALESCE', fn('SUM', col('costCents')), 0), 'costCents'],
      ],
      where: { createdAt: { [Op.gte]: week }, userId: { [Op.ne]: null } },
      group: ['userId'], order: [[fn('COUNT', col('id')), 'DESC']], limit: 20, raw: true,
    })
    const ids = topRows.map(r => r.userId).filter(Boolean)
    const users = ids.length ? await User.findAll({ where: { id: ids }, attributes: ['id', 'name', 'email'], raw: true }) : []
    const umap = Object.fromEntries(users.map(u => [u.id, u]))
    const topUsers = topRows.map(r => ({
      userId: r.userId,
      name: umap[r.userId]?.name || '—',
      email: umap[r.userId]?.email || `#${r.userId}`,
      requests: +r.requests || 0, tokens: +r.tokens || 0, costCents: +r.costCents || 0,
    }))
    res.json({
      today, last7d,
      daily: dailyRows.map(r => ({ date: r.d, requests: +r.requests || 0, tokens: +r.tokens || 0 })),
      byEndpoint: epRows.map(e => ({ endpoint: e.endpoint, requests: +e.requests || 0 })),
      topUsers,
    })
  } catch (error) {
    console.error('[usage/admin/overview]', error)
    res.status(500).json({ message: 'Ошибка загрузки нагрузки' })
  }
})

export default router
