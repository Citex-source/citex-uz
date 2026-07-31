import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Plus, Edit, Trash2, Globe, GlobeLock, RefreshCw, LayoutList, ExternalLink } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'
import { AdminSidebar } from './AdminSidebar'

export default function PagesListPage() {
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/pages')
      setPages(res.data)
    } catch {
      toast.error('Не удалось загрузить страницы')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (slug, title) => {
    if (!confirm(`Удалить страницу "${title}"?`)) return
    try {
      await api.delete(`/pages/${slug}`)
      toast.success('Страница удалена')
      setPages((prev) => prev.filter((p) => p.slug !== slug))
    } catch { toast.error('Ошибка удаления') }
  }

  useEffect(() => { load() }, [])

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <LayoutList size={24} className="text-primary" /> Страницы
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-muted-foreground border border-border rounded-lg hover:bg-surface-alt cursor-pointer"
          >
            <RefreshCw size={14} /> Обновить
          </button>
          <Link
            to="/admin/pages/new/edit"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary-dark transition-colors"
          >
            <Plus size={16} /> Создать
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : pages.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <LayoutList size={40} className="mx-auto mb-3 opacity-30" />
          <p>Нет страниц</p>
        </div>
      ) : (
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-surface-alt text-xs text-muted-foreground uppercase">
                <th className="px-4 py-3 text-left">Название</th>
                <th className="px-4 py-3 text-left">Slug</th>
                <th className="px-4 py-3 text-center">Статус</th>
                <th className="px-4 py-3 text-left">Обновлено</th>
                <th className="px-4 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id || p.slug} className="border-t border-border hover:bg-primary/5">
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{p.title}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground font-mono">/page/{p.slug}</td>
                  <td className="px-4 py-3 text-center">
                    {p.published !== false
                      ? <Globe size={14} className="text-green-500 mx-auto" />
                      : <GlobeLock size={14} className="text-muted-foreground mx-auto" />}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString('ru-RU') : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <a
                        href={`/page/${p.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg inline-flex"
                        title="Открыть страницу"
                      >
                        <ExternalLink size={14} />
                      </a>
                      <Link
                        to={`/admin/pages/${p.slug}/edit`}
                        className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg inline-flex"
                      >
                        <Edit size={14} />
                      </Link>
                      <button
                        onClick={() => handleDelete(p.slug, p.title)}
                        className="p-1.5 text-muted-foreground hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
      </main>
    </div>
  )
}
