import { useState, useRef, useEffect, useCallback } from 'react'
import { Headset, X, Send, ChevronLeft, Plus, Loader2, Clock, Bell, Paperclip, FileText, Image as ImageIcon, Download } from 'lucide-react'
import { ticketsApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useI18n, pick } from '../../i18n/index'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'

const cn = (...classes) => classes.filter(Boolean).join(' ')

// Notification sound (short beep using Web Audio API)
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    osc.type = 'sine'
    gain.gain.setValueAtTime(0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.3)
  } catch { /* silent fallback */ }
}

const STATUS_COLORS = {
  open: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
  in_progress: 'bg-yellow-500/15 text-yellow-500 border-yellow-500/30',
  resolved: 'bg-green-500/15 text-green-500 border-green-500/30',
  closed: 'bg-gray-500/15 text-gray-400 border-gray-500/30',
}

const PRIORITY_COLORS = {
  low: 'bg-gray-500/15 text-gray-400 border-gray-500/30',
  medium: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
  high: 'bg-orange-500/15 text-orange-500 border-orange-500/30',
  urgent: 'bg-red-500/15 text-red-500 border-red-500/30',
}

function getStatusLabels(lang) {
  return {
    open: pick(lang, 'Открыт', 'Ochiq', 'Open'),
    in_progress: pick(lang, 'В работе', 'Jarayonda', 'In progress'),
    resolved: pick(lang, 'Решён', 'Hal qilindi', 'Resolved'),
    closed: pick(lang, 'Закрыт', 'Yopiq', 'Closed'),
  }
}

function getPriorityLabels(lang) {
  return {
    low: pick(lang, 'Низкий', 'Past', 'Low'),
    medium: pick(lang, 'Средний', "O'rta", 'Medium'),
    high: pick(lang, 'Высокий', 'Yuqori', 'High'),
    urgent: pick(lang, 'Срочный', 'Shoshilinch', 'Urgent'),
  }
}

function getCategoryLabels(lang) {
  return {
    technical: pick(lang, 'Техническая', 'Texnik', 'Technical'),
    billing: pick(lang, 'Оплата', "To'lov", 'Billing'),
    account: pick(lang, 'Аккаунт', 'Akkaunt', 'Account'),
    other: pick(lang, 'Другое', 'Boshqa', 'Other'),
  }
}

function getCategories(lang) {
  return [
    { value: 'technical', label: pick(lang, 'Техническая проблема', 'Texnik muammo', 'Technical issue') },
    { value: 'billing', label: pick(lang, 'Оплата', "To'lov", 'Billing') },
    { value: 'account', label: pick(lang, 'Аккаунт', 'Akkaunt', 'Account') },
    { value: 'other', label: pick(lang, 'Другое', 'Boshqa', 'Other') },
  ]
}

function StatusBadge({ status, lang }) {
  const labels = getStatusLabels(lang)
  return (
    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-md border', STATUS_COLORS[status] || STATUS_COLORS.open)}>
      {labels[status] || status}
    </span>
  )
}

function PriorityBadge({ priority, lang }) {
  if (!priority) return null
  const labels = getPriorityLabels(lang)
  return (
    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-md border', PRIORITY_COLORS[priority] || PRIORITY_COLORS.low)}>
      {labels[priority] || priority}
    </span>
  )
}

function formatDate(dateStr, lang) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return pick(lang, 'только что', 'hozirgina', 'just now')
  if (diff < 3600000) return pick(lang, `${Math.floor(diff / 60000)} мин назад`, `${Math.floor(diff / 60000)} daq oldin`, `${Math.floor(diff / 60000)} min ago`)
  if (diff < 86400000) return pick(lang, `${Math.floor(diff / 3600000)} ч назад`, `${Math.floor(diff / 3600000)} soat oldin`, `${Math.floor(diff / 3600000)} h ago`)
  return d.toLocaleDateString(pick(lang, 'ru-RU', 'uz-UZ', 'en-US'), { day: 'numeric', month: 'short', year: 'numeric' })
}

function isImageUrl(url) {
  return /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(url)
}

function AttachmentDisplay({ url, name, compact }) {
  if (!url) return null
  const isImg = isImageUrl(url)
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className={cn(
        'flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 hover:bg-muted/80 transition-colors overflow-hidden',
        compact ? 'p-1.5 mt-1' : 'p-2 mt-1.5'
      )}
    >
      {isImg ? (
        <img src={url} alt={name} className="w-10 h-10 rounded object-cover shrink-0" />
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

function AttachedFilePreview({ file, onRemove, uploading }) {
  if (uploading) {
    return (
      <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-muted/50 border border-border/50 mt-1.5">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Загрузка...</span>
      </div>
    )
  }
  if (!file) return null
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-muted/50 border border-border/50 mt-1.5">
      <Paperclip className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs text-foreground truncate flex-1">{file.name}</span>
      <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-red-500 transition-colors">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

export function TicketWidget() {
  const { user } = useAuth()
  const { lang } = useI18n()

  const CATEGORIES = getCategories(lang)

  const [open, setOpen] = useState(false)
  const [view, setView] = useState('list') // 'list' | 'detail' | 'new'
  const [tickets, setTickets] = useState([])
  const [currentTicket, setCurrentTicket] = useState(null)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [messageInput, setMessageInput] = useState('')
  const [attachedFile, setAttachedFile] = useState(null) // { url, name } after upload
  const [uploading, setUploading] = useState(false)

  // New ticket form
  const [newSubject, setNewSubject] = useState('')
  const [newCategory, setNewCategory] = useState('technical')
  const [newMessage, setNewMessage] = useState('')
  const [newAttachedFile, setNewAttachedFile] = useState(null)
  const [newUploading, setNewUploading] = useState(false)

  const [unreadCount, setUnreadCount] = useState(0)
  const [unreadTickets, setUnreadTickets] = useState({})

  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const newFileInputRef = useRef(null)
  const prevTicketsRef = useRef(null)

  // Upload file handler
  const handleFileUpload = async (file, setFile, setIsUploading) => {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      toast.error(pick(lang, 'Максимум 10 МБ', 'Maksimum 10 MB', 'Maximum 10 MB'))
      return
    }
    setIsUploading(true)
    try {
      const res = await ticketsApi.uploadFile(file)
      setFile({ url: res.data.url, name: res.data.filename || file.name })
    } catch {
      toast.error(pick(lang, 'Ошибка загрузки файла', 'Faylni yuklashda xatolik', 'File upload error'))
    } finally {
      setIsUploading(false)
    }
  }

  // Read/write seen timestamps from localStorage
  const SEEN_KEY = 'ticket_seen'
  const getSeenMap = () => {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') } catch { return {} }
  }
  const markTicketSeen = (id) => {
    const map = getSeenMap()
    map[id] = new Date().toISOString()
    // Prune entries older than 90 days
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000
    for (const key of Object.keys(map)) {
      if (new Date(map[key]).getTime() < cutoff) delete map[key]
    }
    localStorage.setItem(SEEN_KEY, JSON.stringify(map))
    setUnreadTickets(prev => { const n = { ...prev }; delete n[id]; return n })
    setUnreadCount(prev => Math.max(0, prev - 1))
  }

  // Compute unread from tickets list
  const computeUnread = useCallback((ticketsList) => {
    const seen = getSeenMap()
    const unread = {}
    let count = 0
    for (const t of ticketsList) {
      if (t.latestMessage?.isStaff) {
        const msgTime = new Date(t.latestMessage.createdAt).getTime()
        const seenTime = seen[t.id] ? new Date(seen[t.id]).getTime() : 0
        if (msgTime > seenTime) {
          unread[t.id] = true
          count++
        }
      }
    }
    return { unread, count }
  }, [])

  // Scroll to bottom of messages
  useEffect(() => {
    if (view === 'detail') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [currentTicket?.TicketMessages, view])

  // Focus input
  useEffect(() => {
    if (!open || view !== 'detail') return
    const t = setTimeout(() => inputRef.current?.focus(), 100)
    return () => clearTimeout(t)
  }, [open, view])

  // Load tickets when opening list
  const loadTickets = useCallback(async () => {
    setLoading(true)
    try {
      const res = await ticketsApi.my()
      const list = res.data.tickets || res.data || []
      setTickets(list)
      const { unread, count } = computeUnread(list)
      setUnreadTickets(unread)
      setUnreadCount(count)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [computeUnread])

  // Poll for new staff replies every 30s
  useEffect(() => {
    if (!user) return
    const checkNewReplies = async () => {
      try {
        const res = await ticketsApi.my()
        const list = res.data.tickets || res.data || []
        const { unread, count } = computeUnread(list)

        // Detect NEW unread since last check — play sound
        const prev = prevTicketsRef.current
        if (prev) {
          const prevUnread = computeUnread(prev)
          if (count > prevUnread.count) {
            playNotificationSound()
          }
        }
        prevTicketsRef.current = list

        setUnreadTickets(unread)
        setUnreadCount(count)
        // Also update tickets list if widget is open on list view
        if (open && view === 'list') {
          setTickets(list)
        }
      } catch { /* silent */ }
    }
    checkNewReplies()
    const pollInterval = open ? 30000 : 120000 // 30s when open, 2min when closed
    const interval = setInterval(checkNewReplies, pollInterval)
    return () => clearInterval(interval)
  }, [user, open, view, computeUnread])

  // Load single ticket & mark as seen
  const loadTicket = useCallback(async (id) => {
    setLoading(true)
    try {
      const res = await ticketsApi.get(id)
      setCurrentTicket(res.data.ticket || res.data)
      markTicketSeen(id)
      setView('detail')
    } catch {
      toast.error(pick(lang, 'Не удалось загрузить обращение', 'Murojaatni yuklashda xatolik', 'Failed to load ticket'))
    } finally {
      setLoading(false)
    }
  }, [])

  // When widget opens, load tickets
  useEffect(() => {
    if (open && view === 'list') {
      loadTickets()
    }
  }, [open, view, loadTickets])

  // Create new ticket
  const handleCreateTicket = async (e) => {
    e.preventDefault()
    if (!newSubject.trim() || !newMessage.trim()) return

    setSending(true)
    try {
      await ticketsApi.create({
        subject: newSubject.trim(),
        category: newCategory,
        message: newMessage.trim(),
        attachment: newAttachedFile?.url || undefined,
        attachmentName: newAttachedFile?.name || undefined,
      })
      toast.success(pick(lang, 'Обращение создано', 'Murojaat yaratildi', 'Ticket created'))
      setNewSubject('')
      setNewCategory('technical')
      setNewMessage('')
      setNewAttachedFile(null)
      setView('list')
      loadTickets()
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка при создании обращения', 'Murojaat yaratishda xatolik', 'Error creating ticket'))
    } finally {
      setSending(false)
    }
  }

  // Send message in existing ticket
  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!messageInput.trim() || sending || !currentTicket) return

    setSending(true)
    try {
      await ticketsApi.sendMessage(currentTicket.id, {
        text: messageInput.trim(),
        attachment: attachedFile?.url || undefined,
        attachmentName: attachedFile?.name || undefined,
      })
      setMessageInput('')
      setAttachedFile(null)
      // Reload ticket to get updated messages
      await loadTicket(currentTicket.id)
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка отправки сообщения', 'Xabar yuborishda xatolik', 'Error sending message'))
    } finally {
      setSending(false)
    }
  }

  const goToList = () => {
    setCurrentTicket(null)
    setView('list')
  }

  const openNewTicket = () => {
    setNewSubject('')
    setNewCategory('technical')
    setNewMessage('')
    setView('new')
  }

  return (
    <>
      {/* FAB button — positioned above the AI chat button */}
      <button
        onClick={() => setOpen(o => !o)}
        className={cn(
          'fixed bottom-24 right-6 z-50 w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all duration-300',
          open
            ? 'bg-card text-foreground border border-border'
            : 'bg-emerald-600 text-white hover:bg-emerald-700 hover:scale-110'
        )}
        aria-label={pick(lang, "Поддержка", "Qo'llab-quvvatlash", "Support")}
      >
        {open ? <X className="w-5 h-5" /> : <Headset className="w-5 h-5" />}
        {/* Unread badge */}
        {!open && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 flex items-center justify-center px-1 rounded-full bg-red-500 text-white text-[11px] font-bold shadow-md animate-bounce">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Panel */}
      <div
        className={cn(
          'fixed bottom-[8.5rem] right-6 z-50 w-[360px] sm:w-[380px] border border-border rounded-2xl shadow-2xl flex flex-col transition-all duration-300 origin-bottom-right',
          open ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none'
        )}
        style={{ height: '500px', maxHeight: 'calc(100vh - 10rem)', background: 'var(--card)' }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-emerald-600 rounded-t-2xl shrink-0">
          {(view === 'detail' || view === 'new') && (
            <button
              onClick={goToList}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/15 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Headset className="w-4 h-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-white">
              {view === 'new' ? pick(lang, 'Новое обращение', 'Yangi murojaat', 'New ticket') : pick(lang, 'Техническая поддержка', 'Texnik yordam', 'Technical support')}
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Not logged in */}
        {!user && (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
            <Headset className="w-10 h-10 text-muted-foreground mb-4 opacity-40" />
            <p className="text-sm text-muted-foreground mb-4">{pick(lang, 'Войдите для обращения в поддержку', "Qo'llab-quvvatlash uchun tizimga kiring", 'Log in to contact support')}</p>
            <Link
              to="/login"
              onClick={() => setOpen(false)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
            >
              {pick(lang, 'Войти', 'Kirish', 'Log in')}
            </Link>
          </div>
        )}

        {/* VIEW 1: Ticket List */}
        {user && view === 'list' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-border shrink-0">
              <button
                onClick={openNewTicket}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
              >
                <Plus className="w-4 h-4" />
                {pick(lang, 'Новое обращение', 'Yangi murojaat', 'New ticket')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto min-h-0">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
                </div>
              ) : tickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Headset className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm">{pick(lang, 'Нет обращений', 'Murojaatlar yo\'q', 'No tickets')}</p>
                </div>
              ) : (
                <div className="py-1">
                  {tickets.map(ticket => {
                    const hasUnread = unreadTickets[ticket.id]
                    return (
                      <button
                        key={ticket.id}
                        onClick={() => loadTicket(ticket.id)}
                        className={cn(
                          'w-full text-left px-4 py-3 hover:bg-muted/60 transition-colors border-b border-border/50 last:border-0 relative',
                          hasUnread && 'bg-emerald-500/5'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <span className="text-sm font-medium text-foreground truncate flex-1">
                            {ticket.subject}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {hasUnread && (
                              <span className="flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-500 text-white">
                                <Bell className="w-2.5 h-2.5" />
                                1
                              </span>
                            )}
                            <StatusBadge status={ticket.status} lang={lang} />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="w-3 h-3" />
                          <span>{formatDate(ticket.updatedAt || ticket.createdAt, lang)}</span>
                        </div>
                        {ticket.latestMessage && (
                          <p className={cn(
                            'text-xs mt-1 truncate',
                            hasUnread ? 'text-foreground font-medium' : 'text-muted-foreground'
                          )}>
                            {ticket.latestMessage.isStaff && <span className="text-emerald-500">{pick(lang, 'Поддержка: ', "Qo'llab-quvvatlash: ", 'Support: ')}</span>}
                            {ticket.latestMessage.text}
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2a: New Ticket Form */}
        {user && view === 'new' && (
          <form onSubmit={handleCreateTicket} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">{pick(lang, 'Тема', 'Mavzu', 'Subject')}</label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={e => setNewSubject(e.target.value)}
                  placeholder={pick(lang, 'Кратко опишите проблему', 'Muammoni qisqacha tasvirlab bering', 'Briefly describe the problem')}
                  required
                  className="w-full text-sm py-2 px-3 rounded-xl border border-border bg-muted/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">{pick(lang, 'Категория', 'Kategoriya', 'Category')}</label>
                <select
                  value={newCategory}
                  onChange={e => setNewCategory(e.target.value)}
                  className="w-full text-sm py-2 px-3 rounded-xl border border-border bg-muted/60 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-all"
                >
                  {CATEGORIES.map(c => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">{pick(lang, 'Сообщение', 'Xabar', 'Message')}</label>
                <textarea
                  value={newMessage}
                  onChange={e => setNewMessage(e.target.value)}
                  placeholder={pick(lang, 'Подробно опишите вашу проблему...', 'Muammoingizni batafsil tasvirlab bering...', 'Describe your problem in detail...')}
                  required
                  rows={5}
                  className="w-full text-sm py-2 px-3 rounded-xl border border-border bg-muted/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-all resize-none"
                />
              </div>

              {/* Attachment */}
              <div>
                <button
                  type="button"
                  onClick={() => newFileInputRef.current?.click()}
                  disabled={newUploading}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {pick(lang, 'Прикрепить файл (до 10 МБ)', 'Fayl biriktirish (10 MB gacha)', 'Attach file (up to 10 MB)')}
                </button>
                <input
                  ref={newFileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleFileUpload(f, setNewAttachedFile, setNewUploading)
                    e.target.value = ''
                  }}
                />
                <AttachedFilePreview file={newAttachedFile} onRemove={() => setNewAttachedFile(null)} uploading={newUploading} />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-border shrink-0">
              <button
                type="submit"
                disabled={!newSubject.trim() || !newMessage.trim() || sending || newUploading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {pick(lang, 'Отправить', 'Yuborish', 'Send')}
              </button>
            </div>
          </form>
        )}

        {/* VIEW 2b: Ticket Detail */}
        {user && view === 'detail' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
              </div>
            ) : currentTicket ? (
              <>
                {/* Ticket info header */}
                <div className="px-4 py-3 border-b border-border space-y-1.5 shrink-0">
                  <h3 className="text-sm font-semibold text-foreground leading-tight">{currentTicket.subject}</h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={currentTicket.status} lang={lang} />
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0">
                  {(currentTicket.TicketMessages || []).map((msg) => {
                    const isStaff = msg.isStaff
                    const msgUser = msg.User || msg.user
                    return (
                      <div key={msg.id} className={cn('flex', isStaff ? 'justify-start' : 'justify-end')}>
                        <div className={cn('max-w-[85%] space-y-1')}>
                          {isStaff && (
                            <span className="text-[10px] font-medium text-emerald-500 px-1">
                              {msgUser?.name || pick(lang, 'Поддержка', "Qo'llab-quvvatlash", 'Support')}
                            </span>
                          )}
                          <div
                            className={cn(
                              'px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap',
                              isStaff
                                ? 'bg-primary/5 text-foreground rounded-bl-sm border border-border'
                                : 'bg-emerald-600 text-white rounded-br-sm'
                            )}
                          >
                            {msg.text}
                            {msg.attachment && (
                              <AttachmentDisplay url={msg.attachment} name={msg.attachmentName} compact />
                            )}
                          </div>
                          <div className={cn('text-[10px] text-muted-foreground px-1', !isStaff && 'text-right')}>
                            {formatDate(msg.createdAt, lang)}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={bottomRef} />
                </div>

                {/* Message input (only for non-closed tickets) */}
                {currentTicket.status !== 'closed' && (
                  <div className="px-4 py-2 border-t border-border shrink-0">
                    <AttachedFilePreview file={attachedFile} onRemove={() => setAttachedFile(null)} uploading={uploading} />
                    <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0 disabled:opacity-40"
                        title={pick(lang, 'Прикрепить файл', 'Fayl biriktirish', 'Attach file')}
                      >
                        <Paperclip className="w-4 h-4" />
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) handleFileUpload(f, setAttachedFile, setUploading)
                          e.target.value = ''
                        }}
                      />
                      <input
                        ref={inputRef}
                        type="text"
                        value={messageInput}
                        onChange={e => setMessageInput(e.target.value)}
                        placeholder={pick(lang, 'Напишите сообщение...', 'Xabar yozing...', 'Type a message...')}
                        disabled={sending}
                        className="flex-1 text-sm py-2 px-3 rounded-xl border border-border bg-muted/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-all disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={(!messageInput.trim() && !attachedFile) || sending || uploading}
                        className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 hover:bg-emerald-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </button>
                    </form>
                  </div>
                )}

                {currentTicket.status === 'closed' && (
                  <div className="px-4 py-3 border-t border-border text-center shrink-0">
                    <p className="text-xs text-muted-foreground">{pick(lang, 'Обращение закрыто', 'Murojaat yopilgan', 'Ticket closed')}</p>
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                {pick(lang, 'Обращение не найдено', 'Murojaat topilmadi', 'Ticket not found')}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
