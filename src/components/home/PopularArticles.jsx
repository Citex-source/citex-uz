import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Eye, Quote, BookOpen, Loader, ArrowRight, Calendar } from 'lucide-react'
import SectionHeading from '../ui/SectionHeading'
import { articlesApi } from '../../lib/api'
import { useI18n } from '../../i18n'

const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
}
const card = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
}

const catColors = [
  'bg-rose-500/15 text-rose-500',
  'bg-blue-500/15 text-blue-500',
  'bg-amber-500/15 text-amber-500',
  'bg-green-500/15 text-green-500',
  'bg-purple-500/15 text-purple-500',
  'bg-teal-500/15 text-teal-500',
]

function ArticleRow({ article, index }) {
  const id = article.id || article.id
  const authors = Array.isArray(article.authors)
    ? article.authors.map((a) => (typeof a === 'string' ? a : a.name)).filter(Boolean).join(', ')
    : ''
  const category = article.categoryName || article.category || ''
  const journalName = article.journalName || ''
  const views = article.views || 0
  const citations = article.metrics?.citations ?? article.citations ?? 0
  const date = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' })
    : article.date || ''
  const catColor = catColors[index % catColors.length]

  return (
    <motion.div variants={card}>
      <Link
        to={`/articles/${id}`}
        className="group bg-card border border-border rounded-2xl p-5 hover:border-primary/40 hover:shadow-md hover:shadow-black/10 transition-all block"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {category && (
                <span className={`text-xs font-medium px-2 py-1 rounded-full ${catColor}`}>
                  {category}
                </span>
              )}
              {article.relatedCategories?.map((rc) => (
                <span key={rc} className="text-xs px-2 py-1 rounded-full bg-muted text-muted-foreground">
                  {rc}
                </span>
              ))}
              {journalName && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  {journalName}
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2">
              {article.title}
            </h3>
            {authors && (
              <p className="text-sm text-muted-foreground mt-1.5">{authors}</p>
            )}
          </div>

          <div className="flex items-center gap-6 text-sm text-muted-foreground shrink-0">
            {date && (
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />{date}</span>
            )}
            <span className="flex items-center gap-1.5"><Eye className="w-4 h-4" />{views.toLocaleString()}</span>
            <span className="flex items-center gap-1.5"><Quote className="w-4 h-4" />{citations}</span>
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

export default function PopularArticles() {
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)

  const { t } = useI18n()

  useEffect(() => {
    articlesApi.list({ limit: 6, sort: '-views' })
      .then((res) => {
        const d = res.data
        setArticles(Array.isArray(d) ? d : d.data ?? d.articles ?? [])
      })
      .catch((err) => { console.error('PopularArticles load error:', err); setArticles([]) })
      .finally(() => setLoading(false))
  }, [])

  return (
    <section className="py-20 bg-background relative overflow-hidden">
      {/* Background pattern */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.03]" aria-hidden="true">
        <defs>
          <pattern id="pa-articles-bg" x="0" y="0" width="100" height="60" patternUnits="userSpaceOnUse">
            <circle cx="20" cy="30" r="10" fill="none" stroke="#14B8A6" strokeWidth="0.7"/>
            <line x1="27" y1="37" x2="34" y2="44" stroke="#14B8A6" strokeWidth="1" strokeLinecap="round"/>
            <line x1="55" y1="15" x2="95" y2="15" stroke="#14B8A6" strokeWidth="0.5"/>
            <line x1="55" y1="22" x2="85" y2="22" stroke="#14B8A6" strokeWidth="0.5"/>
            <line x1="55" y1="29" x2="90" y2="29" stroke="#14B8A6" strokeWidth="0.5"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pa-articles-bg)"/>
      </svg>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-12">
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-2">{t('sections.popularArticles')}</h2>
            <p className="text-muted-foreground">{t('sections.popularArticlesDesc') || 'Самые читаемые публикации на платформе'}</p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader size={28} className="animate-spin text-muted-foreground" />
          </div>
        ) : (
          <motion.div
            variants={container}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="grid gap-3"
          >
            {articles.map((a, i) => (
              <ArticleRow key={a.id || a.id} article={a} index={i} />
            ))}
          </motion.div>
        )}
      </div>
    </section>
  )
}
