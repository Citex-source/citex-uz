/**
 * Server-side subscription plan checks.
 * Works with Sequelize User instance (flat fields) or JSON (nested subscription).
 *
 * Tier hierarchy (2026-04):
 *   free     -> AI 2/day, InLibrary DB only
 *   standard -> AI 30/day, + UZ sources (Ziyonet, UniLibrary, Tadqiqot)
 *   pro      -> AI unlimited, + World science (OpenAlex, SciHub, PubMed, arXiv)
 *
 * Legacy plans mapped: basic->free, standard->standard, premium->pro
 */

import UsageLog from '../models/UsageLog.js'
import { Op } from 'sequelize'

function getSub(user) {
  if (!user) return null
  // Sequelize instance -- flat fields
  if (user.subscriptionPlan !== undefined) {
    return { plan: user.subscriptionPlan, status: user.subscriptionStatus, expiresAt: user.subscriptionExpiresAt }
  }
  // JSON / toJSON() result -- nested subscription
  return user.subscription || null
}

function isExpired(expiresAt) {
  if (!expiresAt) return false
  const d = new Date(expiresAt)
  if (isNaN(d.getTime())) return true // malformed date -> treat as expired
  return d < new Date()
}

/**
 * Normalize plan name to tier: free / standard / pro
 * Legacy mapping: basic -> free, premium -> pro
 */
export function normalizeTier(plan) {
  if (!plan || plan === 'none') return 'free'
  if (plan === 'basic') return 'free'       // legacy: basic had no AI
  if (plan === 'premium') return 'pro'       // legacy: premium -> pro
  if (plan === 'pro') return 'pro'
  if (plan === 'standard') return 'standard'
  if (plan === 'free') return 'free'
  return 'free'
}

/**
 * Get user's effective tier: free / standard / pro
 * Admin/superadmin always get 'pro'.
 */
export function getUserTier(user) {
  if (!user) return 'free'
  const role = user.role
  if (role === 'admin' || role === 'superadmin') return 'pro'
  const sub = getSub(user)
  if (!sub || sub.status !== 'active' || sub.plan === 'none') return 'free'
  if (isExpired(sub.expiresAt)) return 'free'
  return normalizeTier(sub.plan)
}

export function canReadFullText(user) {
  if (!user) return false
  const role = user.role
  if (role === 'admin' || role === 'superadmin') return true
  const sub = getSub(user)
  if (!sub || sub.status !== 'active' || sub.plan === 'none') return false
  if (isExpired(sub.expiresAt)) return false
  return ['basic', 'standard', 'premium', 'free', 'pro'].includes(sub.plan)
}

export function canDownload(user) {
  if (!user) return false
  const role = user.role
  if (role === 'admin' || role === 'superadmin') return true
  const sub = getSub(user)
  if (!sub || sub.status !== 'active' || sub.plan === 'none') return false
  if (isExpired(sub.expiresAt)) return false
  return ['basic', 'standard', 'premium', 'free', 'pro'].includes(sub.plan)
}

/**
 * canUseChat -- now ALL tiers (including free) can use chat.
 * Rate limits are enforced separately by checkAiLimit().
 */
export function canUseChat(user) {
  if (!user) return false
  return true // all registered users can use chat (rate-limited)
}

const MAX_ARTICLES_PER_MONTH = {
  none: 0,
  free: 5,
  basic: 5,
  standard: 15,
  premium: Infinity,
  pro: Infinity,
}

/**
 * Returns the maximum number of articles a user can submit per calendar month.
 * Admins / superadmins get unlimited submissions.
 */
export function getMaxArticlesPerMonth(user) {
  if (!user) return 0
  const role = user.role
  if (role === 'admin' || role === 'superadmin') return Infinity
  const sub = getSub(user)
  if (!sub || sub.status !== 'active' || sub.plan === 'none') return MAX_ARTICLES_PER_MONTH.none
  if (sub.expiresAt && new Date(sub.expiresAt) < new Date()) return MAX_ARTICLES_PER_MONTH.none
  return MAX_ARTICLES_PER_MONTH[sub.plan] ?? MAX_ARTICLES_PER_MONTH.none
}

// ───────────────────────────────────────────────
// AI Request Rate Limiting (per-day, in-memory)
// ───────────────────────────────────────────────

const AI_DAILY_LIMITS = {
  free: 2,
  standard: 30,
  pro: Infinity,
  premium: Infinity,
}

export function getAiDailyLimit(user) {
  const tier = getUserTier(user)
  if (tier === 'pro' || tier === 'premium') return Infinity
  return AI_DAILY_LIMITS[tier] ?? 2
}

// In-memory daily counter: userId -> { count, date }
const _dailyUsage = new Map()

/**
 * Сколько AI-запросов юзер сделал СЕГОДНЯ — durable-счёт из UsageLog (та же
 * таблица, что показывает /api/usage/today). Считаем все строки за день: их
 * пишет только logUsage() для ask/ask-stream, т.е. это и есть кол-во AI-запросов.
 * Durable + общий для всех 6 cluster-воркеров (in-memory Map для них не годится).
 */
export async function getAiUsedToday(userId) {
  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)
  try {
    return await UsageLog.count({ where: { userId, createdAt: { [Op.gte]: startOfDay } } })
  } catch (e) {
    // При сбое БД НЕ блокируем юзера (fail-open для UX), но и не считаем
    console.warn('[planLimits] getAiUsedToday failed:', e?.message)
    return 0
  }
}

/**
 * Check if user can make an AI request. Returns { allowed, remaining, limit, tier }.
 * ASYNC: считает из durable UsageLog (а не из in-memory Map, который ломается на
 * кластере). Лимит срабатывает одинаково на всех воркерах и переживает рестарт.
 */
export async function checkAiLimit(user) {
  const tier = getUserTier(user)
  if (tier === 'pro') return { allowed: true, remaining: Infinity, limit: Infinity, tier }

  const limit = AI_DAILY_LIMITS[tier] || 2
  const used = await getAiUsedToday(user.id)

  return { allowed: used < limit, remaining: Math.max(0, limit - used), limit, tier }
}

/**
 * Increment AI usage counter for user. Call after successful AI request.
 */
export function incrementAiUsage(userId) {
  const today = new Date().toISOString().slice(0, 10)
  const usage = _dailyUsage.get(userId)

  if (!usage || usage.date !== today) {
    _dailyUsage.set(userId, { count: 1, date: today })
  } else {
    usage.count++
  }
}

// ───────────────────────────────────────────────
// Plagiarism check limits (per tier)
// ───────────────────────────────────────────────

const PLAGIARISM_LIMITS = {
  free:     { maxBytes:  5 * 1024 * 1024, maxChunks:  60, dailyMax:  3 },
  standard: { maxBytes: 20 * 1024 * 1024, maxChunks: 200, dailyMax: 30 },
  pro:      { maxBytes: 50 * 1024 * 1024, maxChunks: 500, dailyMax: 300 },
}

const _plagDailyUsage = new Map()

export function getPlagiarismLimits(user) {
  const tier = getUserTier(user)
  return { tier, ...(PLAGIARISM_LIMITS[tier] || PLAGIARISM_LIMITS.free) }
}

export function checkPlagiarismLimit(user) {
  const lim = getPlagiarismLimits(user)
  const today = new Date().toISOString().slice(0, 10)
  const key = user.id
  const usage = _plagDailyUsage.get(key)
  if (!usage || usage.date !== today) {
    return { allowed: true, remaining: lim.dailyMax, ...lim }
  }
  if (usage.count >= lim.dailyMax) {
    return { allowed: false, remaining: 0, ...lim }
  }
  return { allowed: true, remaining: lim.dailyMax - usage.count, ...lim }
}

export function incrementPlagiarismUsage(userId) {
  const today = new Date().toISOString().slice(0, 10)
  const usage = _plagDailyUsage.get(userId)
  if (!usage || usage.date !== today) {
    _plagDailyUsage.set(userId, { count: 1, date: today })
  } else {
    usage.count++
  }
}

// ───────────────────────────────────────────────
// Database Access Control by Tier
// ───────────────────────────────────────────────

// UZ-source journal IDs (Ziyonet: 587-596, UniLibrary: 612-615)
const UZ_SOURCE_JOURNAL_IDS = new Set([587, 588, 589, 590, 591, 592, 593, 594, 595, 596, 612, 613, 614, 615])

/**
 * Returns allowed data sources for a given tier.
 */
export function getAllowedSources(userTier) {
  switch (userTier) {
    case 'free':
      return {
        searchInlibrary: true,       // inlibrary_articles collection (original journals)
        searchScholarly: false,      // inlibrary_scholarly collection (SciHub, PubMed, arXiv)
        searchOpenAlex: false,       // OpenAlex API enrichment
        filterUzSources: true,       // exclude UniLibrary/Ziyonet from results
      }
    case 'standard':
      return {
        searchInlibrary: true,
        searchScholarly: false,
        searchOpenAlex: false,
        filterUzSources: false,      // include UniLibrary/Ziyonet
      }
    case 'pro':
      return {
        searchInlibrary: true,
        searchScholarly: true,       // SciHub, PubMed, arXiv
        searchOpenAlex: true,        // OpenAlex API enrichment
        filterUzSources: false,
      }
    default:
      return {
        searchInlibrary: true,
        searchScholarly: false,
        searchOpenAlex: false,
        filterUzSources: true,
      }
  }
}

/**
 * Filter out UZ-source articles from results (for free tier).
 * Works with both Article model instances (a.journalId) and source objects.
 */
export function filterByTierAccess(articles, allowed) {
  if (!allowed.filterUzSources) return articles
  return articles.filter(a => {
    const jId = a.journalId || a.journal_id
    if (jId && UZ_SOURCE_JOURNAL_IDS.has(jId)) return false
    return true
  })
}

/**
 * Count how many articles would be locked for upgrade suggestion.
 */
export function countLockedSources(articles, allowed) {
  if (!allowed.filterUzSources && allowed.searchScholarly && allowed.searchOpenAlex) return 0
  let locked = 0
  for (const a of articles) {
    const jId = a.journalId || a.journal_id
    if (allowed.filterUzSources && jId && UZ_SOURCE_JOURNAL_IDS.has(jId)) {
      locked++
    }
  }
  return locked
}
