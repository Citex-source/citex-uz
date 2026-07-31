import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Eye, FileText, Users, TrendingUp, Loader } from 'lucide-react'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState(null)
  const [topArticles, setTopArticles] = useState([])
  const [topAuthors, setTopAuthors] = useState([])

  useEffect(() => {
    Promise.all([
      api.get('/stats/dashboard'),
      api.get('/articles', { params: { limit: 5, sort: '-views', status: 'approved' } }),
      api.get('/authors', { params: { limit: 5 } }),
    ])
      .then(([statsRes, articlesRes, authorsRes]) => {
        setStats(statsRes.data)
        setTopArticles(articlesRes.data.articles || [])
        setTopAuthors(authorsRes.data || [])
      })
      .catch((err) => console.error('AnalyticsPage load error:', err))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex">
        <AdminSidebar />
        <main className="flex-1 ml-60 p-8">
          <div className="flex justify-center py-20">
            <Loader size={24} className="animate-spin text-muted-foreground" />
          </div>
        </main>
      </div>
    )
  }

  const weeklyViews = stats?.weeklyViews || []
  const maxVal = Math.max(...weeklyViews.map(d => d.views || 0), 1)

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-2">
        <BarChart3 size={24} className="text-primary" /> Аналитика
      </h1>

      {/* Summary */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><Eye size={14} /> Просмотры (7 дней)</div>
          <p className="text-2xl font-bold text-foreground">
            {weeklyViews.reduce((s, d) => s + (d.views || 0), 0).toLocaleString()}
          </p>
          <p className="text-xs text-green-500 flex items-center gap-1 mt-1"><TrendingUp size={11} /> Последние 7 дней</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><FileText size={14} /> Всего статей</div>
          <p className="text-2xl font-bold text-foreground">{(stats?.counts?.articles || 0).toLocaleString()}</p>
          <p className="text-xs text-green-500 flex items-center gap-1 mt-1"><TrendingUp size={11} /> Опубликованных</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><Users size={14} /> Пользователи</div>
          <p className="text-2xl font-bold text-foreground">{(stats?.counts?.users || 0).toLocaleString()}</p>
          <p className="text-xs text-green-500 flex items-center gap-1 mt-1"><TrendingUp size={11} /> Зарегистрировано</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Weekly chart */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <h2 className="font-semibold text-foreground mb-4">Просмотры за неделю</h2>
          <div className="flex items-end gap-4 h-48">
            {weeklyViews.length > 0 ? weeklyViews.map((d) => (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{(d.views || 0).toLocaleString()}</span>
                <div
                  className="w-full bg-primary/80 rounded-t-md hover:bg-primary transition-colors"
                  style={{ height: `${((d.views || 0) / maxVal) * 100}%`, minHeight: 4 }}
                />
                <span className="text-[10px] text-muted-foreground">{d.day}</span>
              </div>
            )) : (
              <p className="text-muted-foreground text-sm w-full text-center self-center">Нет данных</p>
            )}
          </div>
        </div>

        {/* Top articles */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <h2 className="font-semibold text-foreground mb-4">Топ статьи</h2>
          <div className="space-y-3">
            {topArticles.length > 0 ? topArticles.map((a, i) => (
              <div key={a.id} className="flex items-center gap-3">
                <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}</span>
                <div className="flex-1 min-w-0"><p className="text-sm text-foreground truncate">{a.title}</p></div>
                <span className="text-xs text-muted-foreground flex items-center gap-1"><Eye size={11} /> {(a.views || 0).toLocaleString()}</span>
              </div>
            )) : <p className="text-muted-foreground text-sm">Нет данных</p>}
          </div>
        </div>

        {/* Top authors */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm lg:col-span-2">
          <h2 className="font-semibold text-foreground mb-4">Топ авторы по цитированиям</h2>
          <div className="grid sm:grid-cols-5 gap-3">
            {topAuthors.length > 0 ? topAuthors.map((a, i) => (
              <div key={a.id || i} className="text-center bg-surface-alt rounded-lg p-3">
                <p className="text-sm font-medium text-foreground">{a.name}</p>
                <p className="text-lg font-bold text-primary mt-1">{(a.citations || 0).toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">цитирований</p>
              </div>
            )) : <p className="text-muted-foreground text-sm col-span-5 text-center">Нет данных</p>}
          </div>
        </div>
      </div>
    </motion.div>
      </main>
    </div>
  )
}
