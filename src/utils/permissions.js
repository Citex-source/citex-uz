// Права доступа по уровням подписки — new tier system (2026-04)
export const PLANS = {
  none: {
    label: 'Без подписки',
    tier: 'free',
    color: 'gray',
    canReadFullText: false,
    canDownload: false,
    canViewStats: false,
    canUseChat: true,        // free tier can use chat (2/day)
    maxArticlesPerMonth: 0,
    canViewAllJournals: false,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
  free: {
    label: 'Бесплатный',
    tier: 'free',
    color: 'gray',
    canReadFullText: false,
    canDownload: false,
    canViewStats: false,
    canUseChat: true,        // 2 AI requests/day
    maxArticlesPerMonth: 5,
    canViewAllJournals: false,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
  basic: {
    label: 'Базовый',
    tier: 'free',
    color: 'blue',
    canReadFullText: true,
    canDownload: true,
    canViewStats: false,
    canUseChat: true,
    maxArticlesPerMonth: 5,
    canViewAllJournals: true,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
  standard: {
    label: 'Стандарт',
    tier: 'standard',
    color: 'teal',
    canReadFullText: true,
    canDownload: true,
    canViewStats: true,
    canUseChat: true,        // 30 AI requests/day
    maxArticlesPerMonth: 15,
    canViewAllJournals: true,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
  premium: {
    label: 'Премиум',
    tier: 'pro',
    color: 'purple',
    canReadFullText: true,
    canDownload: true,
    canViewStats: true,
    canUseChat: true,
    maxArticlesPerMonth: Infinity,
    canViewAllJournals: true,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
  pro: {
    label: 'Про',
    tier: 'pro',
    color: 'purple',
    canReadFullText: true,
    canDownload: true,
    canViewStats: true,
    canUseChat: true,        // unlimited AI
    maxArticlesPerMonth: Infinity,
    canViewAllJournals: true,
    canAccessSearch: true,
    canSeeAbstract: true,
  },
}

export const PLAN_COLORS = {
  none: 'bg-gray-100 text-gray-600',
  free: 'bg-gray-100 text-gray-600',
  basic: 'bg-blue-100 text-blue-700',
  standard: 'bg-teal-100 text-teal-700',
  premium: 'bg-purple-100 text-purple-700',
  pro: 'bg-purple-100 text-purple-700',
}

export const PLAN_BADGE_KEYS = {
  none: null,
  free: 'pricing.free',
  basic: 'pricing.basic',
  standard: 'pricing.standard',
  premium: 'pricing.premium',
  pro: 'pricing.pro',
}

export function getUserPlan(user) {
  if (!user) return PLANS.none
  if (user.role === 'admin' || user.role === 'superadmin') return PLANS.pro
  const plan = user.subscription?.plan || 'none'
  const status = user.subscription?.status
  const expiresAt = user.subscription?.expiresAt
  if (status !== 'active' || plan === 'none') return PLANS.none
  if (expiresAt && new Date(expiresAt) < new Date()) return PLANS.none
  return PLANS[plan] || PLANS.none
}

/**
 * Get effective tier name: free / standard / pro
 */
export function getUserTier(user) {
  const plan = getUserPlan(user)
  return plan.tier || 'free'
}

export function canDo(user, permission) {
  const plan = getUserPlan(user)
  return plan[permission] === true
}
