import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, User, ArrowRight, Search, BookOpen } from 'lucide-react'

import { blogApi } from '../lib/api'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const categoryStyles = {
  active: 'bg-primary text-primary-foreground',
  inactive: 'bg-muted text-muted-foreground hover:text-foreground hover:border-primary/30',
}

export function BlogPage() {
  const { t, lang } = useI18n()
  useDocumentMeta({
    title: t('blog.title'),
    description: t('blog.subtitle'),
  })
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все')
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    blogApi.list()
      .then(res => {
        const d = res.data
        setPosts(Array.isArray(d) ? d : d.posts ?? d.data ?? [])
      })
      .catch((err) => console.error('BlogPage load error:', err))
      .finally(() => setLoading(false))
  }, [])

  const allCategories = ['Все', ...Array.from(new Set(posts.flatMap(p => p.tags ?? [])))]

  const filtered = posts.filter(p =>
    (activeCategory === 'Все' || (p.tags ?? []).includes(activeCategory)) &&
    p.title.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="min-h-screen bg-background">
      {/* Hero section */}
      <div className="bg-[#F5F5F5] relative overflow-hidden border-b border-border">
        <svg className="absolute right-0 top-0 w-[55%] h-full opacity-[0.06] pointer-events-none" viewBox="0 0 600 500" fill="none">
          <g stroke="#94a3b8" strokeWidth="0.8">
            <path d="M250,60 L300,30 L350,60 L350,120 L300,150 L250,120Z" />
            <path d="M300,30 L300,90 M350,60 L300,90 L250,60" />
            <path d="M350,60 L400,30 L450,60 L450,120 L400,150 L350,120Z" />
            <path d="M400,30 L400,90 M450,60 L400,90 L350,60" />
            <path d="M450,60 L500,30 L550,60 L550,120 L500,150 L450,120Z" />
            <path d="M500,30 L500,90 M550,60 L500,90 L450,60" />
            <path d="M300,150 L350,120 L400,150 L400,210 L350,240 L300,210Z" />
            <path d="M350,120 L350,180 M400,150 L350,180 L300,150" />
            <path d="M400,150 L450,120 L500,150 L500,210 L450,240 L400,210Z" />
            <path d="M450,120 L450,180 M500,150 L450,180 L400,150" />
            <path d="M350,240 L400,210 L450,240 L450,300 L400,330 L350,300Z" />
            <path d="M400,210 L400,270 M450,240 L400,270 L350,240" />
            <path d="M450,240 L500,210 L550,240 L550,300 L500,330 L450,300Z" />
            <path d="M500,210 L500,270 M550,240 L500,270 L450,240" />
            <path d="M400,330 L450,300 L500,330 L500,390 L450,420 L400,390Z" />
            <path d="M450,300 L450,360 M500,330 L450,360 L400,330" />
          </g>
        </svg>
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
          <div className="flex flex-col md:flex-row gap-8 items-center">
            <div className="w-full md:w-80 h-56 md:h-64 rounded-2xl overflow-hidden shrink-0 bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <BookOpen className="w-16 h-16 text-primary/30" />
            </div>
            <div className="flex-1 text-center md:text-left">
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
                {t('blog.title')}
              </h1>
              <p className="text-muted-foreground text-sm sm:text-base leading-relaxed mb-4 max-w-xl">
                {t('blog.subtitle')}
              </p>
              <div className="flex items-center gap-2 text-sm text-muted-foreground justify-center md:justify-start">
                <BookOpen className="w-4 h-4 text-primary" />
                {loading ? '...' : `${posts.length} ${t('blog.count')}`}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Search */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('blog.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm"
            />
          </div>
        </div>

        {/* Category filters */}
        <div className="flex flex-wrap gap-2 mb-8">
          {allCategories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={cn(
                "px-4 py-1.5 rounded-full text-sm font-medium border border-border transition-colors",
                activeCategory === cat
                  ? categoryStyles.active
                  : categoryStyles.inactive
              )}
            >
              {cat === 'Все' ? t('blog.all') : cat}
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-card rounded-2xl border border-border overflow-hidden animate-pulse">
                <div className="h-40 bg-muted" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-muted rounded w-1/4" />
                  <div className="h-5 bg-muted rounded w-3/4" />
                  <div className="h-4 bg-muted rounded w-full" />
                  <div className="h-4 bg-muted rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24 text-muted-foreground">
            <Search className="w-12 h-12 mx-auto mb-4 opacity-40" />
            <p className="text-lg font-medium">{t('blog.listEmpty')}</p>
            <p className="text-sm mt-1">{t('blog.listEmptyHint')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map(post => {
              const authorName = typeof post.author === 'string' ? post.author : (post.author)?.name ?? pick(lang, 'Редакция', 'Tahririyat', 'Editorial')
              const firstTag = post.tags?.[0]
              return (
                <Link
                  key={post.id}
                  to={`/blog/${post.slug}`}
                  className="group bg-card rounded-2xl border border-border hover:border-primary/30 hover:shadow-lg transition-all overflow-hidden flex flex-col"
                >
                  {/* Cover image or gradient placeholder */}
                  {post.coverImage ? (
                    <img
                      src={post.coverImage}
                      alt={post.title}
                      className="w-full h-40 object-cover"
                    />
                  ) : (
                    <div className="w-full h-40 bg-muted flex items-center justify-center">
                      <BookOpen className="w-10 h-10 text-muted-foreground/30" />
                    </div>
                  )}

                  <div className="p-5 flex flex-col flex-1">
                    {/* Tag badge */}
                    {firstTag && (
                      <span className="self-start text-xs font-medium px-2.5 py-0.5 rounded-full bg-primary/10 text-primary mb-3">
                        {firstTag}
                      </span>
                    )}

                    {/* Title */}
                    <h2 className="text-base font-bold text-foreground group-hover:text-primary transition-colors mb-2 line-clamp-2">
                      {post.title}
                    </h2>

                    {/* Excerpt */}
                    {post.excerpt && (
                      <p className="text-muted-foreground text-sm leading-relaxed line-clamp-2 mb-4">
                        {post.excerpt}
                      </p>
                    )}

                    {/* Footer */}
                    <div className="mt-auto pt-4 border-t border-border flex items-center justify-between">
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5" />
                          {authorName}
                        </span>
                        {post.publishedAt && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {new Date(post.publishedAt).toLocaleDateString(pick(lang, 'ru-RU', 'uz-UZ', 'en-US'), { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-1 text-primary text-xs font-medium">
                        {t('blog.readMore')} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
