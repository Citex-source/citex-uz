import UsageLog from '../models/UsageLog.js'

/**
 * Estimate tokens from a UTF-8 string. Rough heuristic for streaming paths
 * where the provider doesn't always send a final usage object.
 * ~4 chars per token for mixed RU/UZ/EN. Slightly over-counts to be safe.
 */
export function estimateTokens(text) {
  if (!text) return 0
  return Math.ceil(String(text).length / 4)
}

/**
 * Approximate pricing per million tokens (rough averages across providers).
 * Used only for usage UI; not for actual external invoicing.
 */
const PRICE_PER_M = {
  in: 200,  // cents/M tokens input  (~$2/M)
  out: 800, // cents/M tokens output (~$8/M)
}

export function estimateCostCents(tokensIn, tokensOut) {
  const cIn  = (tokensIn  || 0) * PRICE_PER_M.in  / 1_000_000
  const cOut = (tokensOut || 0) * PRICE_PER_M.out / 1_000_000
  return Math.round(cIn + cOut)
}

/**
 * Persist a usage entry. Best-effort — failures are logged but don't bubble.
 */
export async function logUsage({ userId, endpoint, provider, model, tokensIn, tokensOut, tookMs }) {
  try {
    if (!userId) return
    await UsageLog.create({
      userId,
      endpoint,
      provider: provider || null,
      model: model || null,
      tokensIn: tokensIn || 0,
      tokensOut: tokensOut || 0,
      costCents: estimateCostCents(tokensIn, tokensOut),
      tookMs: tookMs || null,
    })
  } catch (e) {
    console.warn('[usageTracker] logUsage failed:', e?.message)
  }
}

/**
 * Quota per tier (tokens/day, output side). Front-end shows this as the bar max.
 * Free is intentionally tight to nudge upgrade; Pro is effectively unlimited.
 */
export const DAILY_TOKEN_QUOTA = {
  free: 10_000,
  standard: 200_000,
  pro: Infinity,
  premium: Infinity,
}

export function quotaForTier(tier) {
  return DAILY_TOKEN_QUOTA[tier] ?? DAILY_TOKEN_QUOTA.free
}
