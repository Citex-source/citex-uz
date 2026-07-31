import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, BookOpen, Users, Building2, Download, Tag, TrendingUp, ArrowRight, Loader2, Plus } from 'lucide-react'
import { AdminSidebar } from '../../pages/admin/AdminSidebar'
import { statsApi, articlesApi } from '../../lib/api'

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [recent, setRecent] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.allSettled([
      statsApi.public().then(r => setStats(r.data)),
      articlesApi.list({ sort: '-createdAt', limit: 5 }).then(r => {
        const d = r.data
        setRecent(Array.isArray(d) ? d : d.articles ?? d.data ?? [])
      }),
    ]).finally(() => setLoading(false))
  }, [])

  const statCards = [
    { label: 'Статей', value: stats?.totalArticles, icon: FileText, href: '/admin/articles', color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { label: 'Журналов', value: stats?.totalJournals, icon: BookOpen, href: '/admin/journals', color: 'text-teal-400', bg: 'bg-teal-500/10' },
    { label: 'Авторов', value: stats?.totalAuthors, icon: Users, href: '/admin/authors', color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { label: 'Организаций', value: stats?.totalOrganizations, icon: Building2, href: '/admin/organizations', color: 'text-purple-400', bg: 'bg-purple-500/10' },
    { label: 'Категорий', value: Array.isArray(stats?.categories) ? stats.categories.length : stats?.categories, icon: Tag, href: '/admin/categories', color: 'text-rose-400', bg: 'bg-rose-500/10' },
    { label: 'Загрузок', value: stats?.totalDownloads ?? 0, icon: Download, href: '/admin/analytics', color: 'text-green-400', bg: 'bg-green-500/10' },
  ]

  const quickActions = [
    { label: 'Добавить статью', href: '/admin/articles/new', icon: FileText },
    { label: 'Добавить журнал', href: '/admin/journals/new', icon: BookOpen },
    { label: 'Добавить автора', href: '/admin/authors/new', icon: Users },
    { label: 'Добавить категорию', href: '/admin/categories/new', icon: Tag },
  ]

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-6xl">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Дашборд</h1>
              <p className="text-muted-foreground text-sm mt-1">Обзор платформы CiteX</p>
            </div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Статистика в реальном времени</span>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {/* Stats grid */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
                {statCards.map((card) => (
                  <Link
                    key={card.label}
                    to={card.href}
                    className="bg-card rounded-2xl p-5 border border-border hover:border-primary/40 hover:bg-muted transition-all group"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.bg}`}>
                        <card.icon className={`w-5 h-5 ${card.color}`} />
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <p className="text-2xl font-bold text-foreground">
                      {card.value != null ? (card.value ?? 0).toLocaleString() : '—'}
                    </p>
                    <p className="text-sm text-muted-foreground mt-0.5">{card.label}</p>
                  </Link>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Recent articles */}
                <div className="lg:col-span-2 bg-card rounded-2xl border border-border p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="font-semibold text-foreground">Последние статьи</h2>
                    <Link to="/admin/articles" className="text-xs text-primary hover:underline flex items-center gap-1">
                      Все <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="space-y-3">
                    {recent.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">Статьи не найдены</p>
                    ) : recent.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 py-2.5 border-b border-border last:border-0">
                        <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{a.title}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {a.publishedAt ? new Date(a.publishedAt).toLocaleDateString('ru-RU') : '—'}
                          </p>
                        </div>
                        <Link to={`/admin/articles/${a.id}/edit`} className="text-xs text-primary hover:underline shrink-0">
                          Изменить
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick actions */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <h2 className="font-semibold text-foreground mb-5">Быстрые действия</h2>
                  <div className="space-y-2">
                    {quickActions.map((action) => (
                      <Link
                        key={action.href}
                        to={action.href}
                        className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted transition-all group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                          <action.icon className="w-4 h-4 text-primary" />
                        </div>
                        <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{action.label}</span>
                        <Plus className="w-3.5 h-3.5 text-muted-foreground ml-auto" />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
