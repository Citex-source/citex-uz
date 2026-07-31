import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Check, Sparkles, CheckCircle, Database, Globe, Zap, Crown } from 'lucide-react'
import { pricingPlans, CURRENCIES } from '../../data/pricingPlans'
import { useI18n, pick } from '../../i18n/index'
import { useAuth } from '../../context/AuthContext'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const planOrder = { free: 0, none: 0, basic: 0, standard: 1, pro: 2, premium: 3 }
const tierIcons = { free: Database, standard: Globe, pro: Zap, premium: Crown }

export function PricingSection() {
  const { t, lang } = useI18n()
  const { user } = useAuth()

  const userPlan = user?.subscription?.plan || user?.subscriptionPlan || 'none'
  const isActive = (user?.subscription?.status || user?.subscriptionStatus) === 'active'
  const expiresAt = user?.subscription?.expiresAt || user?.subscriptionExpiresAt
  const [currency, setCurrency] = useState(() => { try { return localStorage.getItem('sc_cur_v2') || null } catch { return null } })
  useEffect(() => {
    if (currency) return
    fetch('/api/geo').then(r => r.json()).then(d => setCurrency(d?.currency || 'USD')).catch(() => setCurrency('USD'))
  }, [])
  const curr = currency || 'UZS'
  const curInfo = CURRENCIES[curr] || CURRENCIES.UZS

  return (
    <section className="py-20 bg-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <span className="inline-block px-5 py-2 rounded-full border border-border text-sm font-medium text-foreground mb-4">
            {pick(lang, 'Тарифы', 'Tariflar', 'Plans')}
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">{pick(lang, 'Тарифные планы', 'Tarif rejalari', 'Pricing plans')}</h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-sm">
            {pick(lang, 'Выберите подходящий план для доступа к научным публикациям', 'Ilmiy nashriyotlarga kirish uchun mos rejani tanlang', 'Choose the right plan for access to scientific publications')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
          {pricingPlans.map((plan) => {
            const tier = plan.tier
            const isCurrent = (isActive && userPlan === tier) || (!isActive && tier === 'free')
            const isDowngrade = isActive && planOrder[tier] < planOrder[userPlan]
            const Icon = tierIcons[tier] || Database
            const displayPrice = (plan.prices && plan.prices[curr]) ?? plan.price ?? 0

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative bg-background rounded-2xl p-6 lg:p-8 border transition-all",
                  isCurrent
                    ? "border-primary ring-2 ring-primary/20 shadow-xl shadow-primary/10"
                    : plan.recommended
                      ? "border-primary shadow-xl shadow-primary/10 scale-[1.02]"
                      : "border-border hover:border-primary/30 hover:shadow-lg"
                )}
              >
                {/* Current plan badge */}
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-white bg-green-500 px-3 py-1 rounded-full">
                      <CheckCircle className="w-3 h-3" />
                      {pick(lang, 'Ваш тариф', 'Sizning tarifingiz', 'Your plan')}
                    </span>
                  </div>
                )}

                {/* Recommended badge (only if not current) */}
                {plan.recommended && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-white bg-primary px-3 py-1 rounded-full">
                      <Sparkles className="w-3 h-3" />
                      {pick(lang, 'Популярный', 'Ommabop', 'Popular')}
                    </span>
                  </div>
                )}

                <div className="text-center mb-6">
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-3">
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">{t(plan.nameKey)}</h3>
                  <div className="flex items-baseline justify-center gap-1">
                    {displayPrice === 0 ? (
                      <span className="text-4xl font-bold text-foreground">{pick(lang, 'Бесплатно', 'Bepul', 'Free')}</span>
                    ) : (
                      <>
                        {curInfo.prefix && <span className="text-4xl font-bold text-foreground">{curInfo.prefix}</span>}
                        <span className="text-4xl font-bold text-foreground">{displayPrice.toLocaleString(curInfo.locale, { maximumFractionDigits: curInfo.decimals })}</span>
                        {!curInfo.prefix && <span className="text-muted-foreground">{curr === 'UZS' && lang === 'uz' ? "so'm" : curInfo.symbol}</span>}
                      </>
                    )}
                  </div>
                  {displayPrice > 0 && (
                    <p className="text-sm text-muted-foreground mt-1">{pick(lang, 'в месяц', 'oyiga', 'per month')}</p>
                  )}
                </div>

                <ul className="space-y-3 mb-8">
                  {plan.featureKeys.map((fk, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <Check className="w-5 h-5 text-primary shrink-0 mt-px" />
                      <span className="text-foreground">{t(fk)}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <div className="text-center">
                    <div className="w-full px-4 py-2.5 rounded-full text-sm font-semibold bg-green-500/10 text-green-600 border border-green-500/20">
                      {tier === 'free'
                        ? pick(lang, 'Текущий', 'Joriy', 'Current')
                        : `${pick(lang, 'Активна', 'Faol', 'Active')} ${expiresAt ? `${pick(lang, 'до ', '', 'until ')}${new Date(expiresAt).toLocaleDateString('ru-RU')}` : ''}`}
                    </div>
                  </div>
                ) : isDowngrade ? (
                  <div className="w-full text-center px-4 py-2.5 rounded-full text-sm font-medium text-muted-foreground border border-border cursor-not-allowed opacity-60">
                    {pick(lang, 'Текущий тариф выше', 'Joriy tarif yuqori', 'Current plan is higher')}
                  </div>
                ) : (
                  <Link
                    to={user ? `/checkout/${tier}` : '/register'}
                    className={cn(
                      "block w-full text-center px-4 py-2.5 rounded-full text-sm font-semibold transition-colors",
                      plan.recommended || (isActive && planOrder[tier] > planOrder[userPlan])
                        ? "bg-primary text-white hover:bg-primary-dark"
                        : "border border-border text-foreground hover:bg-primary/5 hover:border-primary/30"
                    )}
                  >
                    {isActive ? pick(lang, 'Повысить тариф', 'Tarifni oshirish', 'Upgrade plan') : pick(lang, 'Выбрать план', 'Rejani tanlash', 'Choose plan')}
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
