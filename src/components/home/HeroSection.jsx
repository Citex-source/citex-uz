import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { statsApi, organizationsApi } from '../../lib/api'
import { useI18n, pick } from '../../i18n/index'

function formatNumFull(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')
}

function AnimatedCounter({ value, suffix = '' }) {
  const [count, setCount] = useState(0)
  const ref = useRef(null)
  const started = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let timer = null
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true
        const steps = 50
        const increment = value / steps
        let cur = 0
        timer = setInterval(() => {
          cur += increment
          if (cur >= value) { setCount(value); clearInterval(timer) }
          else setCount(Math.floor(cur))
        }, 30)
      }
    }, { threshold: 0.2 })
    observer.observe(el)
    return () => { observer.disconnect(); if (timer) clearInterval(timer) }
  }, [value])

  return <span ref={ref}>{formatNumFull(count)}{suffix}</span>
}

const FALLBACK_ORGS = [
  { name: 'Ташкентский Государственный Университет' },
  { name: 'Самаркандский Государственный Университет' },
  { name: 'Национальный Университет Узбекистана' },
  { name: 'Бухарский Государственный Университет' },
  { name: 'Ферганский Государственный Университет' },
  { name: 'Навоийский Государственный Университет' },
  { name: 'Каракалпакский Государственный Университет' },
  { name: 'Андижанский Государственный Университет' },
]

export function HeroSection() {
  const { lang } = useI18n()
  const [stats, setStats] = useState({ totalArticles: 126711, totalAuthors: 121539, totalJournals: 265 })
  const [orgs, setOrgs] = useState(FALLBACK_ORGS)

  useEffect(() => {
    statsApi.public()
      .then(res => {
        const d = res.data
        if (d.totalArticles) setStats(d)
      })
      .catch((err) => console.error('HeroSection stats load error:', err))

    organizationsApi.list()
      .then(res => {
        const d = res.data
        const list = Array.isArray(d) ? d : d.organizations ?? d.data ?? []
        if (list.length > 0) setOrgs(list.slice(0, 12))
      })
      .catch((err) => console.error('HeroSection organizations load error:', err))
  }, [])

  return (
    <section className="relative min-h-[85vh] flex flex-col justify-center bg-background overflow-hidden pt-20">
      {/* Diamond pattern background */}
      <div className="absolute inset-0 hero-pattern opacity-50" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid lg:grid-cols-2 gap-12 items-center">

          {/* Left */}
          <div>
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-bold leading-[1.05] tracking-tight">
              <span className="text-primary">CiteX</span>
            </h1>
            <h2 className="text-2xl sm:text-4xl font-bold text-foreground mt-2 leading-tight">
              {pick(lang, <>Научный ИИ-ассистент<br />для исследований</>, <>Ilmiy sunʼiy intellekt<br />yordamchi</>, <>Scientific AI assistant<br />for research</>)}
            </h2>
            <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-lg">
              {pick(lang, 'Задайте вопрос — ответ на основе реальных исследований со ссылками на источники.', 'Savol bering — javob dalillar va ishonchli manbalarga asoslanadi.', 'Ask a question — get an answer based on real research with links to sources.')}
            </p>

            <Link
              to="/ai-chat"
              className="inline-flex items-center gap-3 mt-8 px-6 py-3.5 bg-primary text-white rounded-full text-sm font-semibold hover:bg-primary-dark transition-colors group"
            >
              {pick(lang, 'Задать вопрос', 'Savol berish', 'Ask a question')}
              <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center group-hover:bg-white/30 transition-colors">
                <Sparkles className="w-4 h-4" />
              </span>
            </Link>
          </div>

          {/* Right — magazine collage + stat cards */}
          <div className="hidden lg:block relative">
            <div className="relative w-full h-[420px]">
              {/* Magazine covers placeholder */}
              <div className="absolute top-0 right-0 w-[340px] h-[380px] rounded-2xl bg-gradient-to-br from-muted to-border overflow-hidden shadow-xl">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="grid grid-cols-2 gap-3 p-6 rotate-[-5deg]">
                    {[1,2,3,4].map(i => (
                      <div key={i} className="w-28 h-36 rounded-lg bg-card border border-border shadow-md flex items-center justify-center">
                        <div className="text-center">
                          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mx-auto mb-2">
                            <span className="text-primary font-bold text-xs">Sc</span>
                          </div>
                          <div className="h-1.5 w-16 bg-muted rounded mx-auto mb-1" />
                          <div className="h-1 w-12 bg-muted rounded mx-auto" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Authors stat card */}
              <div className="absolute top-4 right-[-10px] bg-primary text-white rounded-2xl px-5 py-4 shadow-lg z-10">
                <div className="text-xs font-medium opacity-80">{pick(lang, 'Количество авторов', 'Mualliflar soni', 'Number of authors')}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-2xl font-bold">
                    <AnimatedCounter value={stats.totalAuthors} suffix=" +" />
                  </span>
                  <div className="flex -space-x-2">
                    {['bg-white/30','bg-white/20','bg-white/15'].map((c,i) => (
                      <div key={i} className={`w-7 h-7 rounded-full border-2 border-primary ${c}`} />
                    ))}
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Mobile stats */}
        <div className="flex flex-wrap gap-4 mt-8 lg:hidden">
          <div className="bg-primary text-white rounded-2xl px-4 py-3 flex-1 min-w-[140px]">
            <div className="text-xs opacity-80">{pick(lang, 'Авторов', 'Mualliflar', 'Authors')}</div>
            <div className="text-xl font-bold"><AnimatedCounter value={stats.totalAuthors} suffix=" +" /></div>
          </div>
          <div className="bg-card border border-border rounded-2xl px-4 py-3 flex-1 min-w-[140px]">
            <div className="text-xs text-muted-foreground">{pick(lang, 'Статей', 'Maqolalar', 'Articles')}</div>
            <div className="text-xl font-bold text-foreground"><AnimatedCounter value={stats.totalArticles} suffix=" +" /></div>
          </div>
        </div>
      </div>

      {/* University logos carousel */}
      <div className="relative w-full overflow-hidden py-8 border-t border-border">
        <div className="absolute inset-0 hero-pattern opacity-40" />
        <div className="relative logos-scroll w-max">
          {[...orgs, ...orgs, ...orgs].map((org, i) => (
            <div key={i} className="shrink-0 w-[72px] h-[72px] rounded-full bg-card border border-border flex items-center justify-center shadow-sm">
              {org.logo ? (
                <img src={org.logo} alt={org.name} className="w-11 h-11 object-contain rounded-full" />
              ) : (
                <span className="text-xs font-bold text-primary text-center leading-tight px-1">
                  {org.name?.split(' ').map(w => w[0]).slice(0, 3).join('')}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
