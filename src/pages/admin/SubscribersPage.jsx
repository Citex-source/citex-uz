import { useEffect, useState, useCallback } from 'react'
import { subscribersApi, api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'
import { Search, Trash2, Loader2, AlertTriangle, ChevronLeft, ChevronRight, Mail } from 'lucide-react'
import toast from 'react-hot-toast'

const cn = (...classes) => classes.filter(Boolean).join(' ')
const STATUS_COLORS = {
  active: 'bg-green-500/15 text-green-400',
  inactive: 'bg-muted text-muted-foreground',
}
const STATUS_LABELS = { active: 'Активен', inactive: 'Неактивен' }
const LIMIT = 20

export default function SubscribersPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [deletingId, setDeletingId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const [nl, setNl] = useState({ subject: '', message: '' })
  const [sending, setSending] = useState(false)

  async function sendBroadcast(e) {
    e.preventDefault()
    if (!nl.subject.trim() || nl.message.trim().length < 5) { toast.error('Заполните тему и текст рассылки'); return }
    if (!window.confirm(`Отправить рассылку ${total} активным подписчикам?`)) return
    setSending(true)
    try {
      const r = await api.post('/subscribers/broadcast', { subject: nl.subject.trim(), message: nl.message.trim() })
      toast.success(r.data?.message || 'Рассылка отправлена')
      setNl({ subject: '', message: '' })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка отправки рассылки')
    } finally { setSending(false) }
  }

  const fetchData = useCallback((p) => {
    setLoading(true)
    subscribersApi.list(p, LIMIT)
      .then(r => {
        const d = r.data
        const list = Array.isArray(d) ? d : d.subscribers ?? d.data ?? d.items ?? []
        setItems(list)
        setTotal(d.total ?? d.count ?? list.length)
      })
      .catch((err) => { console.error('SubscribersPage load error:', err); toast.error('Ошибка загрузки подписчиков') })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { fetchData(page) }, [page, fetchData])

  async function handleDelete(id) {
    setDeletingId(id)
    try {
      await subscribersApi.delete(id)
      setItems(prev => prev.filter(s => s.id !== id))
      setTotal(prev => prev - 1)
      toast.success('Подписчик удалён')
    } catch {
      toast.error('Ошибка удаления')
    } finally {
      setDeletingId(null)
      setConfirmId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT))

  const filtered = items.filter((item) => {
    if (!search) return true
    return (item.email || '').toLowerCase().includes(search.toLowerCase())
  })

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-6xl">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-foreground">Подписчики</h1>
          </div>

          {/* Email рассылка */}
          <form onSubmit={sendBroadcast} className="bg-card rounded-2xl border border-border p-5 mb-6 space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">Email рассылка</h2>
              <span className="text-xs text-muted-foreground">→ {total} активных подписчиков</span>
            </div>
            <input
              type="text" value={nl.subject}
              onChange={(e) => setNl(n => ({ ...n, subject: e.target.value }))}
              placeholder="Тема письма"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <textarea
              value={nl.message} rows={5}
              onChange={(e) => setNl(n => ({ ...n, message: e.target.value }))}
              placeholder="Текст рассылки… (переносы строк сохранятся)"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-y"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={sending}
                className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer">
                {sending ? 'Отправка…' : 'Отправить рассылку'}
              </button>
            </div>
          </form>

          {/* Search */}
          <div className="relative mb-5">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по email..."
              className="w-full max-w-sm pl-11 pr-4 py-2.5 rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            />
          </div>

          {/* Table */}
          <div className="bg-card rounded-2xl border border-border overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <p>Ничего не найдено</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Email</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Статус</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Дата подписки</th>
                      <th className="text-right px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row, i) => (
                      <tr
                        key={row.id}
                        className={cn('transition-colors hover:bg-muted', i !== filtered.length - 1 && 'border-b border-border')}
                      >
                        <td className="px-5 py-3.5">
                          <span className="font-medium text-foreground">{row.email}</span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${row.active !== false ? STATUS_COLORS.active : STATUS_COLORS.inactive}`}>
                            {row.active !== false ? STATUS_LABELS.active : STATUS_LABELS.inactive}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground">
                          {row.createdAt ? new Date(row.createdAt).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            {confirmId === row.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleDelete(row.id)}
                                  disabled={deletingId === row.id}
                                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-destructive text-white hover:bg-destructive/90 transition-all"
                                >
                                  {deletingId === row.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <AlertTriangle className="w-3 h-3" />}
                                  Удалить
                                </button>
                                <button onClick={() => setConfirmId(null)} className="text-xs px-2.5 py-1 rounded-lg border border-border text-muted-foreground hover:text-foreground transition-all">
                                  Отмена
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmId(row.id)}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer: count + pagination */}
          <div className="flex items-center justify-between mt-3">
            <p className="text-xs text-muted-foreground">{filtered.length} из {total} записей</p>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                  .reduce((acc, p, i, arr) => {
                    if (i > 0 && p - arr[i - 1] > 1) acc.push('...')
                    acc.push(p)
                    return acc
                  }, [])
                  .map((p, i) =>
                    p === '...' ? (
                      <span key={`dot-${i}`} className="px-1 text-xs text-muted-foreground">...</span>
                    ) : (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={cn(
                          'min-w-[28px] h-7 rounded-lg text-xs font-medium transition-all',
                          p === page
                            ? 'bg-primary/15 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        )}
                      >
                        {p}
                      </button>
                    )
                  )}
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
