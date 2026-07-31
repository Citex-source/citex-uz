import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Check, X, Sparkles, CheckCircle, ChevronDown, Database, Globe, Zap, Crown } from 'lucide-react'
import { pricingPlans, CURRENCIES } from '../data/pricingPlans'
import { useI18n, pick } from '../i18n/index'
import { useAuth } from '../context/AuthContext'
import useDocumentMeta from '../utils/useDocumentMeta'

const cn = (...classes) => classes.filter(Boolean).join(' ')
const planOrder = { free: 0, none: 0, basic: 0, standard: 1, pro: 2, premium: 3 }

const texts = {
  ru: {
    badge: 'Тарифы',
    title: 'Тарифные планы',
    subtitle: 'Выберите подходящий план для доступа к научным публикациям',
    perMonth: 'в месяц',
    perYear: 'в год',
    monthly: 'Помесячно',
    yearly: 'Годовой',
    currency: 'сум',
    yourPlan: 'Ваш тариф',
    popular: 'Популярный',
    activeTo: 'Активна до',
    currentHigher: 'Текущий тариф выше',
    upgrade: 'Повысить тариф',
    choosePlan: 'Выбрать план',
    freePlan: 'Текущий',
    save: 'Экономия 17%',
    comparison: 'Сравнение тарифов',
    feature: 'Возможность',
    planNames: ['Бесплатный', 'Стандарт', 'Про', 'Премиум'],
    compFeatures: [
      'Расширенный поиск по базе',
      'CiteX (оригинальные статьи)',
      'Исследования Узбекистана (530K+)',
      'Мировая наука — OpenAlex (76M+)',
      'AI-ассистент (запросов/день)',
      'AI-движок',
      'Форматы цитирования (APA, ГОСТ, MLA…)',
      'Скачивание UZ-источников',
      'Скачивание всех источников (внешние)',
      'Экспорт библиографии (BibTeX / Word)',
      'Проверка заимствований',
      'Приоритетная поддержка',
      'API-доступ',
    ],
    compMatrix: [
      [true, true, true, true],
      [true, true, true, true],
      [false, true, true, true],
      [false, false, true, true],
      ['2', '30', 'Безлимит', 'Безлимит'],
      ['Groq', 'Groq', 'Claude', 'Claude'],
      [true, true, true, true],
      [false, true, true, true],
      [false, false, true, true],
      [false, false, true, true],
      ['3/день', '30/день', '300/день', 'Безлимит'],
      [false, false, false, true],
      [false, false, false, true],
    ],
    faqTitle: 'Часто задаваемые вопросы',
    faqItems: [
      {
        q: 'Что входит в бесплатный тариф?',
        a: 'Бесплатный тариф включает доступ к базе CiteX (600 000+ оригинальных журнальных статей), расширенный поиск и 2 запроса к AI-ассистенту в день. Регистрация бесплатна и не требует привязки карты.',
      },
      {
        q: 'Чем отличается Стандарт от Про?',
        a: 'Стандарт добавляет доступ к 530 000+ статьям из узбекских источников (Ziyonet, UniLibrary, Tadqiqot) и 30 AI-запросов в день. Про открывает полный доступ к 4.2M+ мировых научных работ (OpenAlex, SciHub, PubMed, arXiv) с безлимитным AI.',
      },
      {
        q: 'Могу ли я отменить подписку?',
        a: 'Да, вы можете отменить подписку в любое время из личного кабинета. После отмены вы сохраните доступ до конца оплаченного периода.',
      },
      {
        q: 'Как оплатить?',
        a: 'Мы принимаем оплату через Payme. Поддерживаются карты Visa, MasterCard, Humo, UzCard. Оплата происходит моментально.',
      },
      {
        q: 'Есть ли скидки для университетов?',
        a: 'Да, мы предоставляем специальные условия для университетов и научных организаций. Свяжитесь с нами по email info@citex.uz.',
      },
    ],
    metaTitle: 'Тарифы',
    metaDesc: 'Тарифные планы CiteX. Выберите подходящий план для доступа к научным публикациям.',
  },
  uz: {
    badge: 'Tariflar',
    title: 'Tarif rejalari',
    subtitle: 'Ilmiy nashriyotlarga kirish uchun mos rejani tanlang',
    perMonth: 'oyiga',
    perYear: 'yiliga',
    monthly: 'Oylik',
    yearly: 'Yillik',
    currency: "so'm",
    yourPlan: 'Sizning tarifingiz',
    popular: 'Ommabop',
    activeTo: 'Faol',
    currentHigher: 'Joriy tarif yuqori',
    upgrade: 'Tarifni oshirish',
    choosePlan: 'Rejani tanlash',
    freePlan: 'Joriy',
    save: '17% tejash',
    comparison: 'Tariflarni solishtirish',
    feature: 'Imkoniyat',
    planNames: ['Bepul', 'Standart', 'Pro', 'Premium'],
    compFeatures: [
      'Kengaytirilgan qidiruv',
      'CiteX (asl maqolalar)',
      'O\'zbekiston tadqiqotlari (530K+)',
      'Jahon ilmi — OpenAlex (76M+)',
      'AI-yordamchi (kuniga so\'rov)',
      'AI-dvigatel',
      'Iqtibos formatlari (APA, GOST, MLA…)',
      'UZ-manbalarni yuklab olish',
      'Barcha manbalarni yuklab olish',
      'Bibliografiya eksporti (BibTeX / Word)',
      'Plagiat tekshiruvi',
      'Ustuvor yordam',
      'API-kirish',
    ],
    compMatrix: [
      [true, true, true, true],
      [true, true, true, true],
      [false, true, true, true],
      [false, false, true, true],
      ['2', '30', 'Cheksiz', 'Cheksiz'],
      ['Groq', 'Groq', 'Claude', 'Claude'],
      [true, true, true, true],
      [false, true, true, true],
      [false, false, true, true],
      [false, false, true, true],
      ['3/kun', '30/kun', '300/kun', 'Cheksiz'],
      [false, false, false, true],
      [false, false, false, true],
    ],
    faqTitle: "Ko'p beriladigan savollar",
    faqItems: [
      {
        q: "Bepul tarifga nima kiradi?",
        a: "Bepul tarif CiteX bazasiga (600 000+ maqola), kengaytirilgan qidiruv va kuniga 2 ta AI so'rovni o'z ichiga oladi. Ro'yxatdan o'tish bepul.",
      },
      {
        q: "Standart va Pro o'rtasidagi farq nima?",
        a: "Standart O'zbekiston manbalaridan 530 000+ maqolaga va kuniga 30 ta AI so'rovga kirish imkonini beradi. Pro esa 4.2M+ jahon ilmiy ishlariga cheksiz AI bilan kirish imkonini beradi.",
      },
      {
        q: "Obunani bekor qilsam bo'ladimi?",
        a: "Ha, obunani istalgan vaqtda bekor qilishingiz mumkin. To'langan davr tugagunicha kirish saqlanadi.",
      },
      {
        q: "Qanday to'lash mumkin?",
        a: "Biz Payme orqali to'lovni qabul qilamiz. Visa, MasterCard, Humo, UzCard kartalari qo'llab-quvvatlanadi.",
      },
      {
        q: "Universitetlar uchun chegirma bormi?",
        a: "Ha, universitetlar va ilmiy tashkilotlar uchun maxsus shartlar mavjud. info@citex.uz orqali bog'laning.",
      },
    ],
    metaTitle: 'Tariflar',
    metaDesc: "CiteX tarif rejalari. Ilmiy nashriyotlarga kirish uchun mos rejani tanlang.",
  },
}

// Tier icons
const tierIcons = {
  free: Database,
  standard: Globe,
  pro: Zap,
  premium: Crown,
}

function FaqItem({ question, answer }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-foreground font-medium hover:bg-muted/50 transition-colors"
      >
        <span>{question}</span>
        <ChevronDown className={cn('w-5 h-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed">
          {answer}
        </div>
      )}
    </div>
  )
}

export default function PricingPage() {
  const { lang } = useI18n()
  const { t } = useI18n()
  const { user } = useAuth()
  const tx = texts[lang] || texts.ru
  const [billingPeriod, setBillingPeriod] = useState('monthly')
  const [currency, setCurrency] = useState(() => { try { return localStorage.getItem('sc_cur_v2') || null } catch { return null } })
  useEffect(() => {
    if (currency) return
    fetch('/api/geo').then(r => r.json()).then(d => setCurrency(d?.currency || 'USD')).catch(() => setCurrency('USD'))
  }, [])
  useEffect(() => { if (currency) { try { localStorage.setItem('sc_cur_v2', currency) } catch {} } }, [currency])
  const curr = currency || 'USD'
  const curInfo = CURRENCIES[curr] || CURRENCIES.USD

  useDocumentMeta({
    title: tx.metaTitle,
    description: tx.metaDesc,
  })

  const userPlan = user?.subscription?.plan || user?.subscriptionPlan || 'none'
  const isActive = (user?.subscription?.status || user?.subscriptionStatus) === 'active'
  const expiresAt = user?.subscription?.expiresAt || user?.subscriptionExpiresAt

  return (
    <div className="min-h-screen">
      {/* Pricing Cards */}
      <section className="py-20 bg-card">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-5 py-2 rounded-full border border-border text-sm font-medium text-foreground mb-4">
              {tx.badge}
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">{tx.title}</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto text-sm">{tx.subtitle}</p>

            {/* Billing toggle */}
            <div className="flex items-center justify-center gap-3 mt-6">
              <button
                onClick={() => setBillingPeriod('monthly')}
                className={cn(
                  'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                  billingPeriod === 'monthly' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tx.monthly}
              </button>
              <button
                onClick={() => setBillingPeriod('yearly')}
                className={cn(
                  'px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5',
                  billingPeriod === 'yearly' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tx.yearly}
                <span className="text-xs bg-green-500/20 text-green-600 px-1.5 py-0.5 rounded-full">{tx.save}</span>
              </button>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-muted rounded-xl mt-3">
              {['RUB', 'UZS', 'USD'].map((c) => (
                <button key={c} onClick={() => setCurrency(c)} className={cn('px-3 py-1.5 text-sm font-medium rounded-lg transition-colors', curr === c ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground')}>
                  {c === 'RUB' ? '₽ RUB' : c === 'UZS' ? pick(lang, 'сум', "so'm", "so'm") : '$ USD'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {pricingPlans.map((plan) => {
              const tier = plan.tier
              const isCurrent = (isActive && userPlan === tier) || (!isActive && tier === 'free')
              const isDowngrade = isActive && planOrder[tier] < planOrder[userPlan]
              const Icon = tierIcons[tier] || Database
              const priceObj = billingPeriod === 'yearly' ? plan.pricesYearly : plan.prices
              const displayPrice = (priceObj && priceObj[curr]) || 0

              return (
                <div
                  key={plan.id}
                  className={cn(
                    'relative bg-background rounded-2xl p-6 lg:p-8 border transition-all',
                    isCurrent
                      ? 'border-primary ring-2 ring-primary/20 shadow-xl shadow-primary/10'
                      : plan.recommended
                        ? 'border-primary shadow-xl shadow-primary/10 scale-[1.02]'
                        : 'border-border hover:border-primary/30 hover:shadow-lg'
                  )}
                >
                  {/* Current plan badge */}
                  {isCurrent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-white bg-green-500 px-3 py-1 rounded-full">
                        <CheckCircle className="w-3 h-3" />
                        {tx.yourPlan}
                      </span>
                    </div>
                  )}

                  {/* Recommended badge (only if not current) */}
                  {plan.recommended && !isCurrent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-white bg-primary px-3 py-1 rounded-full">
                        <Sparkles className="w-3 h-3" />
                        {tx.popular}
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
                      <p className="text-sm text-muted-foreground mt-1">{billingPeriod === 'yearly' ? tx.perYear : tx.perMonth}</p>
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
                        {tier === 'free' ? tx.freePlan : `${tx.activeTo} ${expiresAt ? new Date(expiresAt).toLocaleDateString('ru-RU') : ''}`}
                      </div>
                    </div>
                  ) : isDowngrade ? (
                    <div className="w-full text-center px-4 py-2.5 rounded-full text-sm font-medium text-muted-foreground border border-border cursor-not-allowed opacity-60">
                      {tx.currentHigher}
                    </div>
                  ) : (
                    <Link
                      to={user ? `/checkout/${tier}` : '/register'}
                      className={cn(
                        'block w-full text-center px-4 py-2.5 rounded-full text-sm font-semibold transition-colors',
                        plan.recommended || (isActive && planOrder[tier] > planOrder[userPlan])
                          ? 'bg-primary text-white hover:bg-primary-dark'
                          : 'border border-border text-foreground hover:bg-primary/5 hover:border-primary/30'
                      )}
                    >
                      {isActive ? tx.upgrade : tx.choosePlan}
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Trust block */}
      <div className="bg-background border-t border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
              {pick(lang, 'Безопасная оплата через Payme', 'Payme orqali xavfsiz to\'lov', 'Secure payment via Payme')}
            </span>
            <span className="hidden sm:inline text-border">|</span>
            <span>{pick(lang, 'Отмена в любой момент', 'Istalgan vaqtda bekor qilish', 'Cancel anytime')}</span>
            <span className="hidden sm:inline text-border">|</span>
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              SSL {pick(lang, 'защита', 'himoya', 'protection')}
            </span>
          </div>
        </div>
      </div>

      {/* Feature Comparison Table */}
      <section className="py-16 bg-background">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">{tx.comparison}</h2>
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="w-full border-collapse min-w-[500px]">
              <thead>
                <tr>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-foreground border-b border-border">{tx.feature}</th>
                  {tx.planNames.map((name, i) => (
                    <th key={i} className="text-center py-3 px-4 text-sm font-semibold text-foreground border-b border-border">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tx.compFeatures.map((feat, ri) => (
                  <tr key={ri} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4 text-sm text-foreground">{feat}</td>
                    {tx.compMatrix[ri].map((val, ci) => (
                      <td key={ci} className="text-center py-3 px-4">
                        {val === true ? (
                          <Check className="w-5 h-5 text-green-500 mx-auto" />
                        ) : val === false ? (
                          <X className="w-5 h-5 text-muted-foreground/40 mx-auto" />
                        ) : (
                          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">{val}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 bg-card">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">{tx.faqTitle}</h2>
          <div className="space-y-3">
            {tx.faqItems.map((item, i) => (
              <FaqItem key={i} question={item.q} answer={item.a} />
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
