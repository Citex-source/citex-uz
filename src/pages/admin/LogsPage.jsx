import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ScrollText, Clock, Loader, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'
import { AdminSidebar } from './AdminSidebar'

const ACTION_COLORS = {
  create:   'text-green-600 bg-green-50',
  update:   'text-blue-600 bg-blue-50',
  delete:   'text-red-600 bg-red-50',
  login:    'text-purple-600 bg-purple-50',
  register: 'text-indigo-600 bg-indigo-50',
  subscribe:'text-orange-600 bg-orange-50',
}
const ACTION_LABELS = {
  create:   'Создал',
  update:   'Обновил',
  delete:   'Удалил',
  login:    'Вошёл',
  register: 'Зарегистрировался',
  subscribe:'Подписался',
}

function timeAgo(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000)
  if (diff < 60) return `${diff} сек назад`
  if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`
  return new Date(dateStr).toLocaleDateString('ru-RU')
}

export default function LogsPage() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(1)

  const load = async (p = 1) => {
    setLoading(true)
    try {
      const { data } = await api.get('/logs', { params: { page: p, limit: 20 } })
      setLogs(data.logs || [])
      setTotal(data.total || 0)
      setPages(data.pages || 1)
    } catch {
      toast.error('Ошибка загрузки логов')
    } finally {
      setLoading(false)
    }
  }

  const handleClear = async () => {
    if (!confirm(`Удалить все логи (${total} записей)?`)) return
    try {
      const { data } = await api.delete('/logs')
      toast.success(data.message)
      setLogs([])
      setTotal(0)
      setPages(1)
      setPage(1)
    } catch {
      toast.error('Ошибка очистки логов')
    }
  }

  useEffect(() => { load(page) }, [page])

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <ScrollText size={24} className="text-primary" /> Логи активности
          <span className="text-sm font-normal text-muted-foreground">({total})</span>
        </h1>
        {total > 0 && (
          <button
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
          >
            <Trash2 size={14} /> Очистить логи
          </button>
        )}
      </div>
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader size={24} className="animate-spin text-muted-foreground" />
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="bg-surface-alt text-xs text-muted-foreground uppercase">
                <th className="px-4 py-3 text-left">Пользователь</th>
                <th className="px-4 py-3 text-left">Действие</th>
                <th className="px-4 py-3 text-left">Цель</th>
                <th className="px-4 py-3 text-right">Время</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-t border-border hover:bg-primary/5">
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{log.userName || log.user?.name || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ACTION_COLORS[log.action] || 'text-muted-foreground bg-surface-alt'}`}>
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground max-w-xs truncate">{log.target || '—'}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground text-right">
                    <span className="flex items-center justify-end gap-1">
                      <Clock size={12} /> {timeAgo(log.createdAt)}
                    </span>
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={4} className="text-center py-10 text-muted-foreground text-sm">Логи отсутствуют</td></tr>
              )}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="p-4 border-t border-border flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Страница {page} из {pages} · Всего {total}</p>
            <div className="flex gap-1">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 text-xs border border-border rounded-lg disabled:opacity-40 hover:bg-surface-alt cursor-pointer">← Назад</button>
              <button disabled={page >= pages} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 text-xs border border-border rounded-lg disabled:opacity-40 hover:bg-surface-alt cursor-pointer">Вперёд →</button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
      </main>
    </div>
  )
}
