import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle, XCircle, Clock, Eye, ChevronDown } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'
import { AdminSidebar } from './AdminSidebar'

const STATUS_TABS = [
  { key: 'pending',  label: 'Ожидают',  color: 'text-yellow-600' },
  { key: 'approved', label: 'Одобрены', color: 'text-green-600' },
  { key: 'rejected', label: 'Отклонены',color: 'text-red-600' },
  { key: 'all',      label: 'Все',      color: 'text-muted-foreground' },
]

export default function ModerationPage() {
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusTab, setStatusTab] = useState('pending')
  const [expanded, setExpanded] = useState(null)
  const [noteMap, setNoteMap] = useState({})
  const [pendingCount, setPendingCount] = useState(0)

  const load = async (status) => {
    setLoading(true)
    try {
      const [res, pendingRes] = await Promise.all([
        api.get('/articles/moderation', { params: { status } }),
        api.get('/articles/moderation', { params: { status: 'pending' } }),
      ])
      setArticles(res.data)
      setPendingCount(Array.isArray(pendingRes.data) ? pendingRes.data.length : 0)
    } catch { toast.error('Ошибка загрузки') }
    finally { setLoading(false) }
  }

  useEffect(() => { load(statusTab) }, [statusTab])

  const moderate = async (id, status) => {
    const label = status === 'approved' ? 'одобрить' : 'отклонить'
    if (!confirm(`Вы уверены, что хотите ${label} эту статью?`)) return
    try {
      await api.put(`/articles/${id}/moderate`, { status, moderationNote: noteMap[id] || '' })
      toast.success(status === 'approved' ? 'Статья одобрена' : 'Статья отклонена')
      load(statusTab)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка')
    }
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
      <h1 className="text-2xl font-bold text-foreground mb-6">Модерация статей</h1>

      {/* Tabs */}
      <div className="flex gap-1 bg-surface-alt rounded-xl p-1 mb-6 w-fit">
        {STATUS_TABS.map(({ key, label }) => (
          <button key={key} onClick={() => setStatusTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              statusTab === key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}>
            {label}
            {key === 'pending' && pendingCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 bg-yellow-500 text-white text-xs rounded-full">{pendingCount}</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : articles.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Clock size={40} className="mx-auto mb-3 opacity-30" />
          <p>Нет статей с таким статусом</p>
        </div>
      ) : (
        <div className="space-y-3">
          {articles.map((a, i) => (
            <motion.div key={a.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="bg-card rounded-xl border border-border shadow-sm overflow-hidden"
            >
              {/* Header */}
              <div className="p-5 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      a.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                      a.status === 'approved' ? 'bg-green-100 text-green-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {a.status === 'pending' ? 'На рассмотрении' : a.status === 'approved' ? 'Одобрена' : 'Отклонена'}
                    </span>
                    {a.categoryName && <span className="text-xs text-muted-foreground">{a.categoryName}</span>}
                  </div>
                  <h3 className="font-semibold text-foreground line-clamp-2">{a.title}</h3>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    <span>От: {a.submittedByName || 'Неизвестно'}</span>
                    <span>{new Date(a.createdAt).toLocaleDateString('ru-RU')}</span>
                  </div>
                </div>
                <button onClick={() => setExpanded(expanded === a.id ? null : a.id)}
                  className="p-2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                  <ChevronDown size={18} className={`transition-transform ${expanded === a.id ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Expanded details */}
              {expanded === a.id && (
                <div className="px-5 pb-5 border-t border-border pt-4 space-y-3">
                  {a.abstract && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground mb-1">Аннотация</p>
                      <p className="text-sm text-foreground">{a.abstract}</p>
                    </div>
                  )}
                  {a.keywords?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {a.keywords.map((k, i) => (
                        <span key={`${k}-${i}`} className="px-2 py-0.5 bg-surface-alt text-muted-foreground text-xs rounded-full">{k}</span>
                      ))}
                    </div>
                  )}
                  {a.submissionNote && (
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-xs font-medium text-blue-700 mb-1">Письмо от автора</p>
                      <p className="text-sm text-blue-800">{a.submissionNote}</p>
                    </div>
                  )}
                  {a.plagiarismScore != null && (
                    <div className={`p-3 rounded-lg ${a.plagiarismVerdict === 'high' ? 'bg-red-50 border border-red-200' : a.plagiarismVerdict === 'medium' ? 'bg-amber-50 border border-amber-200' : 'bg-emerald-50 border border-emerald-200'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-medium">Проверка заимствований <span className="font-normal text-muted-foreground">(advisory, не основание для отклонения)</span></p>
                        <span className={`text-xs font-bold ${a.plagiarismVerdict === 'high' ? 'text-red-700' : a.plagiarismVerdict === 'medium' ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {a.plagiarismScore}% · {a.plagiarismVerdict}
                        </span>
                      </div>
                      {/* Full metrics panel */}
                      {a.plagiarismResult?.metrics && (
                        <div className="grid grid-cols-4 gap-2 mt-2 text-[10px]">
                          <MetricCell label="без цитат" value={a.plagiarismResult.metrics.uncited_overlap} />
                          <MetricCell label="1 источник" value={a.plagiarismResult.metrics.max_single_source} />
                          <MetricCell label="self" value={a.plagiarismResult.metrics.self_overlap} hint="Собственные работы" />
                          <MetricCell label="без boilerplate" value={a.plagiarismResult.metrics.boilerplate_adjusted} />
                        </div>
                      )}
                      {a.plagiarismResult?.sources?.length > 0 && (
                        <ul className="text-xs space-y-0.5 mt-2">
                          {a.plagiarismResult.sources.slice(0, 3).map((s, i) => (
                            <li key={i} className="truncate">
                              <span className="font-mono">{(s.max_score * 100).toFixed(0)}%</span> · {s.title?.slice(0, 80) || 'без названия'}
                              {s.publication_year && <span className="text-muted-foreground"> · {s.publication_year}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                      {/* Explainability: top matched spans with match type */}
                      {a.plagiarismResult?.matched_spans?.length > 0 && (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                            Проблемные фрагменты ({a.plagiarismResult.matched_spans.length})
                          </summary>
                          <div className="mt-2 space-y-2 max-h-56 overflow-y-auto">
                            {a.plagiarismResult.matched_spans.slice(0, 10).map((s, i) => (
                              <div key={i} className="border border-border rounded p-2 bg-white/60">
                                <div className="flex items-center gap-2 mb-1">
                                  {s.match_type && (
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold uppercase ${
                                      s.match_type === 'exact' ? 'bg-red-100 text-red-700' :
                                      s.match_type === 'partial' ? 'bg-amber-100 text-amber-700' :
                                      'bg-blue-100 text-blue-700'
                                    }`}>
                                      {s.match_type === 'exact' ? 'точное' : s.match_type === 'partial' ? 'частичное' : 'семант.'}
                                    </span>
                                  )}
                                  {s.section && <span className="italic text-muted-foreground text-[10px]">{s.section}</span>}
                                  <span className="ml-auto font-mono text-[10px]">{(s.source_score * 100).toFixed(0)}%</span>
                                </div>
                                <p className="text-[11px] leading-snug"><b>Текст:</b> {s.chunk_text}</p>
                                <p className="text-[11px] leading-snug text-muted-foreground mt-1"><b>→</b> {s.matched_text}</p>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                      <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
                        {a.submissionPdfPath && (
                          <a href={`/api/articles/${a.id}/submission-pdf`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            📎 PDF рукописи
                          </a>
                        )}
                        {a.plagiarismResult?.formula_version && (
                          <span>формула {a.plagiarismResult.formula_version} · корпус {a.plagiarismResult.corpus_version}</span>
                        )}
                      </div>
                    </div>
                  )}
                  {a.moderationNote && a.status !== 'pending' && (
                    <div className={`p-3 rounded-lg ${a.status === 'rejected' ? 'bg-red-50' : 'bg-green-50'}`}>
                      <p className="text-xs font-medium mb-1">Комментарий редактора</p>
                      <p className="text-sm">{a.moderationNote}</p>
                    </div>
                  )}

                  {/* Moderation actions */}
                  {a.status === 'pending' && (
                    <div className="space-y-2 pt-2">
                      <textarea
                        value={noteMap[a.id] || ''}
                        onChange={(e) => setNoteMap((m) => ({ ...m, [a.id]: e.target.value }))}
                        rows={2}
                        placeholder="Комментарий для автора (необязательно)"
                        className="w-full px-3 py-2 rounded-lg border border-border text-sm focus:outline-none focus:border-primary resize-none"
                      />
                      <div className="flex gap-2">
                        <button onClick={() => moderate(a.id, 'approved')}
                          className="flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors cursor-pointer">
                          <CheckCircle size={15} /> Одобрить
                        </button>
                        <button onClick={() => moderate(a.id, 'rejected')}
                          className="flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors cursor-pointer">
                          <XCircle size={15} /> Отклонить
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
      </main>
    </div>
  )
}

function MetricCell({ label, value, hint }) {
  return (
    <div className="bg-white/60 rounded px-1.5 py-1 border border-border/50" title={hint}>
      <div className="text-[9px] uppercase tracking-wide text-muted-foreground truncate">{label}</div>
      <div className="font-mono font-semibold">{value != null ? `${Number(value).toFixed(1)}%` : '—'}</div>
    </div>
  )
}
