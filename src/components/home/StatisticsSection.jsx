import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Building2, TrendingUp } from 'lucide-react'
import { statsApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useI18n, pick } from '../../i18n/index'

function AnimatedCounter({ value, suffix = '' }) {
  const [count, setCount] = useState(0)
  const ref = useRef(null)
  const started = useRef(false)

  useEffect(() => {
    if (!ref.current || value === 0) return
    let timer = null
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true
        const steps = 60
        const increment = value / steps
        let cur = 0
        timer = setInterval(() => {
          cur += increment
          if (cur >= value) { setCount(value); clearInterval(timer) }
          else setCount(Math.floor(cur))
        }, 25)
      }
    }, { threshold: 0.2 })
    observer.observe(ref.current)
    return () => { observer.disconnect(); if (timer) clearInterval(timer) }
  }, [value])

  const formatted = count >= 1000
    ? String(count).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')
    : String(count)

  return <span ref={ref}>{formatted}{suffix}</span>
}

function formatK(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`
  return String(n)
}

export function StatisticsSection() {
  const { user } = useAuth()
  const { lang } = useI18n()
  const [stats, setStats] = useState(null)
  const [growth, setGrowth] = useState([])

  useEffect(() => {
    statsApi.public()
      .then(res => setStats(res.data))
      .catch((err) => console.error('StatisticsSection stats load error:', err))
    statsApi.growth()
      .then(res => setGrowth(res.data || []))
      .catch((err) => console.error('StatisticsSection growth load error:', err))
  }, [])

  const currentYear = new Date().getFullYear()
  const completedYears = growth.filter(d => d.year < currentYear)
  const recentGrowth = completedYears.slice(-10)
  const maxCount = Math.max(...recentGrowth.map(d => d.count), 1)

  const lastTwo = completedYears.slice(-2)
  const growthPercent = lastTwo.length === 2 && lastTwo[0].count > 0
    ? Math.round(((lastTwo[1].count - lastTwo[0].count) / lastTwo[0].count) * 100)
    : null

  const totalAllYears = completedYears.reduce((sum, d) => sum + d.count, 0)

  return (
    <section className="py-20 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Badge + Title */}
        <div className="text-center mb-12">
          <span className="inline-block px-5 py-2 rounded-full border border-border text-sm font-medium text-foreground mb-4">
            {pick(lang, 'Статистика', 'Statistika', 'Statistics')}
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
            {pick(lang, 'Мы в Цифрах', 'Biz raqamlarda', 'We in Numbers')}
          </h2>
          <p className="text-muted-foreground mt-2 max-w-lg mx-auto text-sm">
            {pick(lang, 'Где научные идеи, данные и цифры складываются в смысл', 'Ilmiy g\'oyalar, ma\'lumotlar va raqamlar ma\'noga ega bo\'ladigan joy', 'Where scientific ideas, data and figures come together into meaning')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Bar chart card — articles growth */}
          <div className="lg:col-span-2 stat-card-light rounded-2xl p-8">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold text-foreground mb-1">
                  {pick(lang, 'Динамика Роста Статей', 'Maqolalar o\'sish dinamikasi', 'Article Growth Dynamics')}
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  {growthPercent !== null
                    ? growthPercent > 0
                      ? pick(lang,
                        `В ${lastTwo[1].year} году количество публикаций выросло на ${growthPercent}% по сравнению с ${lastTwo[0].year} годом`,
                        `${lastTwo[1].year} yilda nashrlar soni ${lastTwo[0].year} yilga nisbatan ${growthPercent}% ga oshdi`,
                        `In ${lastTwo[1].year} the number of publications grew by ${growthPercent}% compared to ${lastTwo[0].year}`)
                      : growthPercent < 0
                        ? pick(lang,
                          `В ${lastTwo[1].year} году количество публикаций снизилось на ${Math.abs(growthPercent)}%`,
                          `${lastTwo[1].year} yilda nashrlar soni ${Math.abs(growthPercent)}% ga kamaydi`,
                          `In ${lastTwo[1].year} the number of publications decreased by ${Math.abs(growthPercent)}%`)
                        : pick(lang,
                          `В ${lastTwo[1].year} году количество публикаций осталось на уровне прошлого года`,
                          `${lastTwo[1].year} yilda nashrlar soni o'tgan yil darajasida qoldi`,
                          `In ${lastTwo[1].year} the number of publications stayed at last year's level`)
                    : pick(lang, 'Статистика публикаций по годам', 'Yillar bo\'yicha nashrlar statistikasi', 'Publication statistics by year')}
                </p>
              </div>
              {growthPercent !== null && growthPercent > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500/10 text-green-500 text-sm font-semibold shrink-0">
                  <TrendingUp className="w-4 h-4" />
                  +{growthPercent}%
                </div>
              )}
            </div>

            <div className="flex items-end gap-2 sm:gap-3 overflow-x-clip" style={{ height: '220px' }}>
              {recentGrowth.length > 0 ? recentGrowth.map((bar, i) => {
                const heightPct = Math.max((bar.count / maxCount) * 100, 6)
                const isMax = bar.count === maxCount
                const isLast = i === recentGrowth.length - 1
                return (
                  <div key={bar.year} className="flex-1 flex flex-col items-center justify-end h-full group cursor-default">
                    {/* Count above bar */}
                    <span className={`text-[11px] font-bold mb-1.5 ${isMax ? 'text-primary' : isLast ? 'text-primary/80' : 'text-muted-foreground'}`}>
                      {formatK(bar.count)}
                    </span>
                    {/* Bar */}
                    <div
                      className={`w-full rounded-lg relative transition-all duration-500 ${
                        isMax
                          ? 'bg-gradient-to-t from-primary to-primary/80 shadow-lg shadow-primary/25'
                          : isLast
                            ? 'bg-gradient-to-t from-primary/60 to-primary/40'
                            : 'bg-primary/15 group-hover:bg-primary/30'
                      }`}
                      style={{ height: `${heightPct}%`, minHeight: '12px' }}
                    >
                      {/* Tooltip on hover */}
                      <div className="absolute -top-9 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                        <div className="bg-foreground text-background text-[11px] font-medium px-2.5 py-1 rounded-lg whitespace-nowrap shadow-lg">
                          {bar.count.toLocaleString('ru-RU')} {pick(lang, 'статей', 'maqola', 'articles')}
                        </div>
                      </div>
                    </div>
                    {/* Year */}
                    <span className={`text-[11px] mt-2 ${isMax || isLast ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                      {bar.year}
                    </span>
                  </div>
                )
              }) : (
                <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
                  {pick(lang, 'Загрузка данных...', 'Ma\'lumotlar yuklanmoqda...', 'Loading data...')}
                </div>
              )}
            </div>
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-6">
            {/* Organizations card */}
            <div className="stat-card-light rounded-2xl p-6 flex-1">
              <h3 className="text-lg font-bold text-foreground mb-1">
                {pick(lang, 'Количество организаций', 'Tashkilotlar soni', 'Number of organizations')}
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {pick(lang, 'Организации, представленные на платформе', 'Platformada taqdim etilgan tashkilotlar', 'Organizations represented on the platform')}
              </p>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
                  <Building2 className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{pick(lang, `На ${currentYear} год`, `${currentYear} yilga`, `As of ${currentYear}`)}</div>
                  <div className="text-xs text-muted-foreground">{pick(lang, 'Активных', 'Faol', 'Active')}</div>
                </div>
                <div className="ml-auto text-3xl font-bold text-primary">
                  <AnimatedCounter value={stats?.totalOrganizations ?? 0} />
                </div>
              </div>
            </div>

            {/* Authors growth */}
            <div className="stat-card-light rounded-2xl p-6 flex-1">
              <h3 className="text-lg font-bold text-foreground text-center mb-1">
                {pick(lang, 'Авторы на платформе', 'Platformadagi mualliflar', 'Authors on the platform')}
              </h3>
              <p className="text-sm text-muted-foreground text-center mb-4">
                {pick(lang, 'Общее количество авторов', 'Mualliflarning umumiy soni', 'Total number of authors')}
              </p>
              <div className="flex justify-center">
                <div className="relative w-28 h-28">
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" className="text-border" strokeWidth="8" />
                    <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" className="text-primary" strokeWidth="8"
                      strokeDasharray="251" strokeDashoffset="50" strokeLinecap="round"
                      transform="rotate(-90 50 50)" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold text-primary">
                      {stats?.totalAuthors ? formatK(stats.totalAuthors) : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CTA card */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="stat-card-light rounded-2xl p-8 flex flex-col justify-center">
            <h3 className="text-xl font-bold text-foreground mb-2">{pick(lang, 'Количество статей', 'Maqolalar soni', 'Number of articles')}</h3>
            <div className="text-4xl font-bold text-primary">
              <AnimatedCounter value={stats?.totalArticles ?? 0} suffix=" +" />
            </div>
            <p className="text-sm text-muted-foreground mt-2">{pick(lang, 'Опубликованных научных работ', 'Nashr etilgan ilmiy ishlar', 'Published scientific works')}</p>
          </div>
          <div className="rounded-2xl p-8 bg-primary text-white flex flex-col justify-center">
            <h3 className="text-2xl font-bold mb-2">
              {pick(lang, 'Станьте частью большого сообщества', 'Katta jamoaning bir qismi bo\'ling', 'Become part of a large community')}
            </h3>
            <Link
              to={user ? "/tools" : "/register"}
              className="inline-flex items-center gap-2 mt-4 px-6 py-3 bg-white/20 rounded-full text-sm font-semibold hover:bg-white/30 transition-colors w-fit"
            >
              {pick(lang, 'Стать автором', 'Muallif bo\'lish', 'Become an author')}
              <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          </div>
        </div>
      </div>

    </section>
  )
}
