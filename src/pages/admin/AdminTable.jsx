import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Plus, Pencil, Trash2, Loader2, AlertTriangle } from 'lucide-react'

import { AdminSidebar } from './AdminSidebar'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export function AdminTable({
  title, items, columns, loading, createHref, onDelete, onEditHref
}) {
  const [search, setSearch] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)

  const filtered = items.filter((item) => {
    if (!search) return true
    return Object.values(item).some(v =>
      typeof v === 'string' && v.toLowerCase().includes(search.toLowerCase())
    )
  })

  async function handleDelete(id) {
    if (!onDelete) return
    setDeletingId(id)
    try {
      await onDelete(id)
    } finally {
      setDeletingId(null)
      setConfirmId(null)
    }
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-6xl">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
            {createHref && (
              <Link to={createHref} className="flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Добавить
                </Link>
            )}
          </div>

          {/* Search */}
          <div className="relative mb-5">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Поиск в ${title.toLowerCase()}...`}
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
                      {columns.map((col) => (
                        <th key={col.key} className="text-left px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                          {col.label}
                        </th>
                      ))}
                      {(onDelete || onEditHref) && (
                        <th className="text-right px-5 py-3.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                          Действия
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row, i) => (
                      <tr
                        key={row.id}
                        className={cn('transition-colors hover:bg-muted', i !== filtered.length - 1 && 'border-b border-border')}
                      >
                        {columns.map((col) => (
                          <td key={col.key} className="px-5 py-3.5">
                            {col.render ? col.render(row) : String(row[col.key] ?? '—')}
                          </td>
                        ))}
                        {(onDelete || onEditHref) && (
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-2">
                              {onEditHref && (
                                <Link to={onEditHref(row)}
                                  className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
                                >
                                  <Pencil className="w-4 h-4" />
                                </Link>
                              )}
                              {onDelete && (
                                confirmId === row.id ? (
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
                                )
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-3">{filtered.length} из {items.length} записей</p>
        </div>
      </main>
    </div>
  )
}
