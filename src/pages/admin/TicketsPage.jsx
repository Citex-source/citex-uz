import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Headset, RefreshCw, X, Send, ChevronLeft, ChevronRight, Paperclip, FileText, Download, Loader2 } from 'lucide-react'
import { ticketsApi } from '../../lib/api'
import toast from 'react-hot-toast'
import { AdminSidebar } from './AdminSidebar'

const STATUS_LABELS = { open: 'Открыт', in_progress: 'В работе', resolved: 'Решён', closed: 'Закрыт' }
const STATUS_COLORS = {
  open: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-surface-alt text-muted-foreground',
}
const PRIORITY_LABELS = { low: 'Низкий', medium: 'Средний', high: 'Высокий', urgent: 'Срочный' }
const PRIORITY_COLORS = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
}
const CATEGORY_LABELS = { technical: 'Техническая', billing: 'Оплата', account: 'Аккаунт', other: 'Другое' }

const STAT_CARDS = [
  { key: 'open', label: 'Открытые', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
  { key: 'in_progress', label: 'В работе', color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-200' },
  { key: 'resolved', label: 'Решённые', color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200' },
  { key: 'closed', label: 'Закрытые', color: 'text-gray-500', bg: 'bg-gray-50', border: 'border-gray-200' },
]

function UserAvatar({ user, size = 32 }) {
  if (user?.avatar) {
    return <img src={user.avatar} alt={user.name} className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
  }
  const initials = (user?.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div className="rounded-full bg-primary/15 text-primary flex items-center justify-center font-semibold shrink-0" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </div>
  )
}

function isImageUrl(url) {
  return /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(url)
}

function AttachmentBubble({ url, name }) {
  if (!url) return null
  const isImg = isImageUrl(url)
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="flex items-center gap-2 mt-1.5 p-2 rounded-lg border border-border/60 bg-background/50 hover:bg-background transition-colors"
    >
      {isImg ? (
        <img src={url} alt={name} className="w-12 h-12 rounded object-cover shrink-0" />
      ) : (
        <div className="w-10 h-10 rounded bg-primary/10 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4 text-primary" />
        </div>
      )}
      <span className="text-xs text-foreground truncate flex-1">{name || 'Файл'}</span>
      <Download className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
    </a>
  )
}

export default function TicketsPage() {
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({})
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterPriority, setFilterPriority] = useState('')

  // Detail panel
  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [attachedFile, setAttachedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const messagesEndRef = useRef(null)

  const loadStats = async () => {
    try {
      const res = await ticketsApi.stats()
      setStats(res.data || {})
    } catch { /* silent */ }
  }

  const loadTickets = async () => {
    setLoading(true)
    try {
      const res = await ticketsApi.listAll(page, filterStatus || undefined, filterPriority || undefined)
      const data = res.data
      setTickets(Array.isArray(data) ? data : data.tickets || [])
      setTotalPages(data.totalPages || data.pages || 1)
    } catch { toast.error('Не удалось загрузить тикеты') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadStats() }, [])
  useEffect(() => { loadTickets() }, [page, filterStatus, filterPriority])

  const openDetail = async (ticket) => {
    setSelected(ticket)
    setReplyText('')
    setAttachedFile(null)
    setDetailLoading(true)
    try {
      const res = await ticketsApi.get(ticket.id)
      setSelected(res.data)
    } catch { toast.error('Не удалось загрузить тикет') }
    finally { setDetailLoading(false) }
  }

  useEffect(() => {
    if (selected && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [selected?.TicketMessages])

  const handleStatusChange = async (newStatus) => {
    if (!selected) return
    setStatusUpdating(true)
    try {
      await ticketsApi.updateStatus(selected.id, newStatus)
      setSelected((prev) => ({ ...prev, status: newStatus }))
      setTickets((prev) => prev.map((t) => t.id === selected.id ? { ...t, status: newStatus } : t))
      loadStats()
      toast.success('Статус обновлён')
    } catch (err) { toast.error(err.response?.data?.message || 'Ошибка') }
    finally { setStatusUpdating(false) }
  }

  const handleFileUpload = async (file) => {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { toast.error('Максимум 10 МБ'); return }
    setUploading(true)
    try {
      const res = await ticketsApi.uploadFile(file)
      setAttachedFile({ url: res.data.url, name: res.data.filename || file.name })
    } catch { toast.error('Ошибка загрузки файла') }
    finally { setUploading(false) }
  }

  const handleReply = async () => {
    if ((!replyText.trim() && !attachedFile) || !selected) return
    setSending(true)
    try {
      await ticketsApi.reply(selected.id, {
        text: replyText.trim() || '',
        attachment: attachedFile?.url || undefined,
        attachmentName: attachedFile?.name || undefined,
      })
      const res = await ticketsApi.get(selected.id)
      setSelected(res.data)
      setTickets((prev) => prev.map((t) => t.id === selected.id ? { ...t, status: res.data.status } : t))
      setReplyText('')
      setAttachedFile(null)
      loadStats()
    } catch (err) { toast.error(err.response?.data?.message || 'Не удалось отправить') }
    finally { setSending(false) }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleReply()
    }
  }

  const refresh = () => {
    loadTickets()
    loadStats()
  }

  // Helper to get user from ticket (Sequelize returns capital U)
  const getTicketUser = (t) => t.User || t.user

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Headset size={24} className="text-primary" /> Техническая поддержка
            </h1>
            <button onClick={refresh} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-muted-foreground border border-border rounded-lg hover:bg-surface-alt cursor-pointer">
              <RefreshCw size={14} /> Обновить
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-4 gap-4 mb-6">
            {STAT_CARDS.map((card) => (
              <div key={card.key} className={`${card.bg} ${card.border} border rounded-xl px-4 py-3`}>
                <p className="text-xs text-muted-foreground mb-1">{card.label}</p>
                <p className={`text-2xl font-bold ${card.color}`}>{stats[card.key] ?? 0}</p>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3 mb-4">
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
              className="px-3 py-1.5 text-sm border border-border rounded-lg bg-card text-foreground cursor-pointer"
            >
              <option value="">Все статусы</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select
              value={filterPriority}
              onChange={(e) => { setFilterPriority(e.target.value); setPage(1) }}
              className="px-3 py-1.5 text-sm border border-border rounded-lg bg-card text-foreground cursor-pointer"
            >
              <option value="">Все приоритеты</option>
              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Headset size={40} className="mx-auto mb-3 opacity-30" />
              <p>Нет обращений</p>
            </div>
          ) : (
            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-alt text-xs text-muted-foreground uppercase">
                    <th className="px-4 py-3 text-left">#ID</th>
                    <th className="px-4 py-3 text-left">Пользователь</th>
                    <th className="px-4 py-3 text-left">Тема</th>
                    <th className="px-4 py-3 text-left">Категория</th>
                    <th className="px-4 py-3 text-left">Приоритет</th>
                    <th className="px-4 py-3 text-left">Статус</th>
                    <th className="px-4 py-3 text-left">Дата</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => {
                    const ticketUser = getTicketUser(t)
                    return (
                      <tr
                        key={t.id}
                        onClick={() => openDetail(t)}
                        className="border-t border-border hover:bg-primary/5 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 text-sm text-muted-foreground font-mono">
                          {t.id}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar user={ticketUser} size={30} />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{ticketUser?.name || '—'}</p>
                              <p className="text-xs text-muted-foreground truncate">{ticketUser?.email || '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-foreground max-w-[200px] truncate">{t.subject}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{CATEGORY_LABELS[t.category] || t.category || '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[t.priority] || 'bg-gray-100 text-gray-600'}`}>
                            {t.priority === 'urgent' && (
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                              </span>
                            )}
                            {PRIORITY_LABELS[t.priority] || t.priority}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[t.status] || 'bg-surface-alt text-muted-foreground'}`}>
                            {STATUS_LABELS[t.status] || t.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {t.createdAt ? new Date(t.createdAt).toLocaleDateString('ru-RU') : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-border hover:bg-surface-alt disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm text-muted-foreground">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-border hover:bg-surface-alt disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </motion.div>
      </main>

      {/* Ticket Detail Slide-out Panel */}
      <AnimatePresence>
        {selected && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 z-40"
              onClick={() => setSelected(null)}
            />

            {/* Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className="fixed inset-y-0 right-0 z-50 w-full max-w-lg bg-card border-l border-border shadow-2xl flex flex-col"
            >
              {/* Panel header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar user={getTicketUser(selected)} size={36} />
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-foreground truncate">{selected.subject || 'Обращение'}</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {getTicketUser(selected)?.name || '—'} &middot; {getTicketUser(selected)?.email || '—'}
                    </p>
                  </div>
                </div>
                <button onClick={() => setSelected(null)} className="p-1.5 rounded-lg hover:bg-surface-alt cursor-pointer shrink-0">
                  <X size={18} />
                </button>
              </div>

              {/* Ticket meta */}
              <div className="px-5 py-3 border-b border-border flex flex-wrap items-center gap-3 text-sm shrink-0">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[selected.priority] || ''}`}>
                  {selected.priority === 'urgent' && (
                    <span className="relative inline-flex h-2 w-2 mr-1 align-middle">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                    </span>
                  )}
                  {PRIORITY_LABELS[selected.priority] || selected.priority}
                </span>
                <span className="text-xs text-muted-foreground">{CATEGORY_LABELS[selected.category] || selected.category}</span>
                <span className="text-xs text-muted-foreground">
                  {selected.createdAt ? new Date(selected.createdAt).toLocaleString('ru-RU') : ''}
                </span>

                {/* Status dropdown */}
                <select
                  value={selected.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  disabled={statusUpdating}
                  className={`ml-auto text-xs px-2 py-1 rounded-lg border border-border cursor-pointer font-medium ${STATUS_COLORS[selected.status] || ''}`}
                >
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {detailLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="w-6 h-6 border-3 border-primary border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  (selected.TicketMessages || []).map((msg) => {
                    const isStaff = msg.isStaff
                    const msgUser = msg.User || msg.user
                    return (
                      <div key={msg.id} className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}>
                        <div className={`flex gap-2.5 max-w-[85%] ${isStaff ? 'flex-row-reverse' : ''}`}>
                          <UserAvatar user={isStaff ? (msgUser || { name: 'Поддержка' }) : (msgUser || getTicketUser(selected))} size={28} />
                          <div className={`rounded-xl px-4 py-2.5 ${isStaff ? 'bg-primary/10 text-foreground' : 'bg-surface-alt text-foreground'}`}>
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-xs font-semibold ${isStaff ? 'text-primary' : 'text-muted-foreground'}`}>
                                {isStaff ? (msgUser?.name || 'Поддержка') : (msgUser?.name || getTicketUser(selected)?.name || 'Пользователь')}
                              </span>
                              {isStaff && msgUser?.role && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  {msgUser.role === 'superadmin' ? 'Администратор' : 'Модератор'}
                                </span>
                              )}
                              <span className="text-[10px] text-muted-foreground">
                                {msg.createdAt ? new Date(msg.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                            <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
                            {msg.attachment && <AttachmentBubble url={msg.attachment} name={msg.attachmentName} />}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply input */}
              {selected.status !== 'closed' && (
                <div className="px-5 py-3 border-t border-border shrink-0">
                  {/* Attached file preview */}
                  {(attachedFile || uploading) && (
                    <div className="flex items-center gap-2 px-2 py-1.5 mb-2 rounded-lg bg-surface-alt border border-border">
                      {uploading ? (
                        <>
                          <Loader2 size={14} className="animate-spin text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">Загрузка...</span>
                        </>
                      ) : (
                        <>
                          <Paperclip size={14} className="text-muted-foreground shrink-0" />
                          <span className="text-xs text-foreground truncate flex-1">{attachedFile?.name}</span>
                          <button onClick={() => setAttachedFile(null)} className="text-muted-foreground hover:text-red-500 transition-colors cursor-pointer">
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="self-end px-2 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-40"
                      title="Прикрепить файл"
                    >
                      <Paperclip size={16} />
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleFileUpload(f)
                        e.target.value = ''
                      }}
                    />
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Написать ответ... (Ctrl+Enter)"
                      rows={2}
                      className="flex-1 resize-none rounded-lg border border-border px-3 py-2 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <button
                      onClick={handleReply}
                      disabled={(!replyText.trim() && !attachedFile) || sending || uploading}
                      className="self-end px-3 py-2 rounded-lg bg-primary text-white hover:bg-primary/90 disabled:opacity-40 cursor-pointer disabled:cursor-default transition-colors"
                    >
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
