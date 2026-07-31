import { useState, useRef, useEffect, useCallback } from 'react'
import { Send, Sparkles, User, Loader2, Plus, Trash2, MessageCircle, FileText, ExternalLink, ArrowLeft, X, Lock, BookOpen, Database, Globe, Search, Upload, Download, Square } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import DOMPurify from 'dompurify'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { getUserPlan } from '../utils/permissions'
import { useI18n, pick } from '../i18n/index'
import { BRAND } from '../config/brand'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const SUGGESTIONS = {
  ru: [
    { text: 'Методы машинного обучения в медицине', icon: '🧬' },
    { text: 'Современные педагогические подходы в образовании', icon: '📚' },
    { text: 'Влияние климата на сельское хозяйство', icon: '🌍' },
    { text: 'Антиоксиданты и их роль в организме', icon: '🔬' },
  ],
  uz: [
    { text: 'Tibbiyotda mashinali o\'qitish usullari', icon: '🧬' },
    { text: 'Ta\'limda zamonaviy pedagogik yondashuvlar', icon: '📚' },
    { text: 'Iqlimning qishloq xo\'jaligiga ta\'siri', icon: '🌍' },
    { text: 'Antioksidantlar va ularning organizmdagi roli', icon: '🔬' },
  ],
}

const SOURCE_BADGES = {
  CiteX: { label: 'CiteX', color: 'bg-primary/10 text-primary', icon: BookOpen },
  OpenAlex: { label: 'OpenAlex', color: 'bg-blue-500/10 text-blue-600', icon: Globe },
  Scholarly: { label: 'Внешний источник', color: 'bg-emerald-500/10 text-emerald-600', icon: Globe },
  DataCite: { label: 'DataCite', color: 'bg-purple-500/10 text-purple-600', icon: Database },
  Crossref: { label: 'Crossref', color: 'bg-orange-500/10 text-orange-600', icon: FileText },
}

// Экспорт библиографии источников в BibTeX (скачивание файла)
function exportBibliography(sources, isUz) {
  if (!sources || !sources.length) return
  const esc = (x) => String(x || '').replace(/[{}]/g, '')
  const bib = sources.map((s, i) => {
    const first = (s.authors || '').split(/[,;]/)[0].trim().split(/\s+/).pop() || 'ref'
    const key = (first + (s.year || '') + (i + 1)).replace(/[^A-Za-z0-9]/g, '')
    const authors = (s.authors || '').split(/[,;]/).map(a => a.trim()).filter(Boolean).join(' and ')
    const lines = [`@article{${key},`]
    if (s.title) lines.push(`  title = {${esc(s.title)}},`)
    if (authors) lines.push(`  author = {${esc(authors)}},`)
    if (s.year) lines.push(`  year = {${s.year}},`)
    if (s.doi) lines.push(`  doi = {${esc(s.doi)}},`)
    if (s.url) lines.push(`  url = {${s.url}},`)
    lines.push(`  note = {${esc(s.source || 'CiteX')}}`)
    lines.push('}')
    return lines.join('\n')
  }).join('\n\n')
  const blob = new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'citex-bibliography.bib'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// Escape HTML entities before markdown processing to prevent XSS
function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function renderMarkdown(text) {
  if (!text) return ''
  let safe = escapeHtml(text)
  safe = safe
    .replace(/^### (.+)$/gm, '<h4 class="font-semibold text-foreground mt-3 mb-1 text-[1.05em]">$1</h4>')
    .replace(/^## (.+)$/gm, '<h3 class="font-semibold text-foreground mt-4 mb-1.5 text-[1.15em]">$1</h3>')
    .replace(/`([^`]+)`/g, '<code class="bg-muted px-1.5 py-0.5 rounded text-[0.85em] font-mono">$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\[(\d+)\]/g, '<sup class="inline-flex items-center justify-center w-4 h-4 rounded bg-primary/10 text-primary text-[10px] font-bold ml-0.5 cursor-default">$1</sup>')
    .replace(/^- (.+)$/gm, '<li class="ml-4 list-disc text-[1em] leading-relaxed">$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 list-decimal text-[1em] leading-relaxed">$2</li>')
    .replace(/^---$/gm, '<hr class="my-3 border-border"/>')
    .replace(/\n\n/g, '</p><p class="mt-2">')
    .replace(/\n/g, '<br/>')
  return DOMPurify.sanitize(safe)
}

export default function AiChatPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { lang } = useI18n()
  const plan = getUserPlan(user)
  const hasAccess = plan.canUseChat === true
  const isUz = lang === 'uz'

  const [chatList, setChatList] = useState([])
  const [chatId, setChatIdRaw] = useState(() => {
    try { return sessionStorage.getItem('ai_chat_id') || null } catch { return null }
  })
  const setChatId = useCallback((id) => {
    setChatIdRaw(id)
    try { if (id) sessionStorage.setItem('ai_chat_id', id); else sessionStorage.removeItem('ai_chat_id') } catch {}
  }, [])
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [thinking, setThinking] = useState('')
  // Сайдбар: на десктопе открыт, на мобиле (drawer) — закрыт по умолчанию
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const containerRef = useRef(null)
  const lastUserRef = useRef(null)
  const prevMsgCount = useRef(0)
  const abortRef = useRef(null)
  const pendingResumeRef = useRef(null)

  // Q&A settings — citation format, min references, answer language, mode
  const CITATION_FORMATS = ['APA','MLA','ГОСТ','IEEE','AMA','CSE','ACS','GSA','AIP','APS','CEP']
  const LANGS = [
    { code: 'auto', label: 'Auto' },
    { code: 'ru', label: 'Русский' },
    { code: 'uz', label: "O'zbek" },
    { code: 'en', label: 'English' },
    { code: 'de', label: 'Deutsch' },
    { code: 'fr', label: 'Français' },
    { code: 'es', label: 'Español' },
    { code: 'zh', label: '中文' },
    { code: 'ar', label: 'العربية' },
    { code: 'tr', label: 'Türkçe' },
  ]
  const [citationFormat, setCitationFormat] = useState(() => { try { return localStorage.getItem('sc_citation_format') || 'APA' } catch { return 'APA' } })
  const [minRefs, setMinRefs] = useState(() => { try { return parseInt(localStorage.getItem('sc_min_refs') || '8', 10) } catch { return 8 } })
  const [answerLang, setAnswerLang] = useState(() => { try { return localStorage.getItem('sc_answer_lang') || 'auto' } catch { return 'auto' } })
  const [answerMode, setAnswerMode] = useState(() => { try { return localStorage.getItem('sc_answer_mode') || 'academic' } catch { return 'academic' } })
  useEffect(() => { try { localStorage.setItem('sc_citation_format', citationFormat) } catch {} }, [citationFormat])
  useEffect(() => { try { localStorage.setItem('sc_min_refs', String(minRefs)) } catch {} }, [minRefs])
  useEffect(() => { try { localStorage.setItem('sc_answer_lang', answerLang) } catch {} }, [answerLang])
  useEffect(() => { try { localStorage.setItem('sc_answer_mode', answerMode) } catch {} }, [answerMode])
  const [fontScale, setFontScale] = useState(() => { try { return parseInt(localStorage.getItem('sc_chat_font') || '16', 10) } catch { return 16 } })
  useEffect(() => { try { localStorage.setItem('sc_chat_font', String(fontScale)) } catch {} }, [fontScale])

  useEffect(() => {
    if (!hasAccess) return
    const t = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(t)
  }, [hasAccess])
  useEffect(() => {
    const added = messages.length > prevMsgCount.current
    prevMsgCount.current = messages.length
    // Только при НОВОМ вопросе — мягкий пиннинг к верху (ChatGPT-стиль). Во время генерации НЕ скроллим:
    // текст спокойно растёт вниз, без дёрганья на каждом токене.
    if (added && messages[messages.length - 1]?.role === 'user') {
      requestAnimationFrame(() => lastUserRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }, [messages.length])
  useEffect(() => {
    if (!hasAccess) return
    loadChatList()
    if (chatId) loadChat(chatId)
  }, [hasAccess])

  // ── Token usage (today) ─────────────────────────────────────────────
  const [tokenStats, setTokenStats] = useState(null)
  const loadTokenStats = useCallback(async () => {
    try { const res = await api.get('/usage/today'); setTokenStats(res.data) } catch {}
  }, [])
  useEffect(() => {
    if (!hasAccess) return
    loadTokenStats()
    const id = setInterval(loadTokenStats, 30000)
    return () => clearInterval(id)
  }, [hasAccess, loadTokenStats])

  // История диалогов — с клиентским кэшем (localStorage, по юзеру): мгновенный рендер
  // из кэша + фон-обновление с сервера; при ошибке/офлайне остаётся клиентская копия.
  const loadChatList = useCallback(async () => {
    const key = 'sc_chats_' + (user?.id || 'anon')
    try { const c = JSON.parse(localStorage.getItem(key) || '[]'); if (Array.isArray(c) && c.length) setChatList(c) } catch {}
    try {
      const res = await api.get('/chats')
      setChatList(res.data)
      try { localStorage.setItem(key, JSON.stringify(res.data || [])) } catch {}
    } catch { /* оставляем клиентский кэш истории */ }
  }, [user?.id])

  if (!hasAccess) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center max-w-md px-6">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-5 mx-auto">
            <Lock className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-foreground mb-3">{pick(lang, 'AI-ассистент', 'AI yordamchi', 'AI Assistant')}</h2>
          <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
            {pick(lang, 'Доступен для пользователей с подпиской Стандарт и выше.', 'Standart va undan yuqori obuna foydalanuvchilari uchun.', 'Available for users with a Standard subscription or higher.')}
          </p>
          <button onClick={() => navigate('/pricing')} className="px-6 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors">
            {pick(lang, 'Оформить подписку', 'Obuna rasmiylashtirish', 'Subscribe')}
          </button>
        </div>
      </div>
    )
  }

  const loadChat = useCallback(async (id) => {
    try {
      const res = await api.get(`/chats/${id}/messages`)
      const msgs = res.data.messages.map(m => ({
        id: m.id, role: m.role, text: m.text,
        sources: m.sources ? (Array.isArray(m.sources) ? m.sources : JSON.parse(m.sources)) : [],
        related: [],
      }))
      setMessages(msgs)
      setChatId(id)
      chatIdRef.current = id
      // на мобиле закрываем drawer после выбора чата
      if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false)

      // If last message is from user — assistant response was lost, auto-resume
      if (msgs.length > 0 && msgs[msgs.length - 1].role === 'user') {
        pendingResumeRef.current = { text: msgs[msgs.length - 1].text, msgs }
      }
    } catch { startNewChat() }
  }, [])

  const startNewChat = () => {
    setChatId(null); chatIdRef.current = null; setMessages([]); setInput('')
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false)
    const t = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(t)
  }

  const deleteChat = async (id, e) => {
    e.stopPropagation()
    try {
      await api.delete(`/chats/${id}`)
      setChatList(prev => prev.filter(c => c.id !== id))
      if (chatId === id) startNewChat()
    } catch {}
  }

  const chatIdRef = useRef(null)
  useEffect(() => { chatIdRef.current = chatId }, [chatId])

  const sendMessage = async (text, resumeMsgs) => {
    if (!text.trim() || loading || streaming) return

    let updated
    if (resumeMsgs) {
      // Resume mode: messages already loaded from DB, don't add user msg again
      updated = resumeMsgs
    } else {
      const userMsg = { id: Date.now(), role: 'user', text: text.trim() }
      updated = [...messages, userMsg]
      setMessages(updated)
      setInput('')
    }
    setLoading(true)

    const assistantId = Date.now() + 1
    const history = updated.map(m => ({ role: m.role, text: m.text }))
    const token = localStorage.getItem('token') || sessionStorage.getItem('token')

    try {
      abortRef.current = new AbortController()
      const resp = await fetch('/api/rag/ask-stream', {
        method: 'POST',
        signal: abortRef.current.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          messages: history,
          chatId: chatIdRef.current,
          citationFormat,
          minReferences: minRefs,
          answerLanguage: answerLang,
          answerMode,
        }),
      })

      if (!resp.ok || !resp.body) throw new Error('Stream failed')

      setMessages(prev => [...prev, { id: assistantId, role: 'assistant', text: '', sources: [], related: [] }])
      setLoading(false)
      setStreaming(true)

      const reader = resp.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let fullText = ''
      let rafPending = false
      let thinkBuf = ''

      const flushText = () => {
        rafPending = false
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, text: fullText } : m))
        if (thinkBuf) { setThinking(thinkBuf); thinkBuf = '' }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const data = JSON.parse(line.slice(6))
            if (data.type === 'sources') {
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, searchMeta: data.searchMeta || null, _retrievedCount: (data.sources || []).length } : m))
              if (data.chatId) { setChatId(data.chatId); chatIdRef.current = data.chatId }
            } else if (data.type === 'cited_sources' || data.type === 'finalize') {
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, text: (data.text != null ? data.text : m.text), sources: data.sources || m.sources || [], related: data.related || [] } : m))
            } else if (data.type === 'thinking') {
              thinkBuf += data.text
              if (!rafPending) { rafPending = true; requestAnimationFrame(flushText) }
            } else if (data.type === 'delta') {
              fullText += data.text
              if (!rafPending) { rafPending = true; requestAnimationFrame(flushText) }
            } else if (data.type === 'done') {
              if (rafPending) flushText()
              setStreaming(false)
              setThinking('')
              loadChatList()
              loadTokenStats()
            } else if (data.type === 'error') {
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, text: data.message || 'Ошибка' } : m))
              setStreaming(false)
              setThinking('')
            }
          } catch {}
        }
      }
      if (rafPending) flushText()
      setStreaming(false)
    } catch (streamErr) {
      if (streamErr?.name === 'AbortError') { setStreaming(false); setLoading(false); loadChatList(); return }
      setStreaming(false)
      setThinking('')
      try {
        const res = await api.post('/rag/ask', {
          messages: history,
          chatId: chatIdRef.current,
          citationFormat,
          minReferences: minRefs,
          answerLanguage: answerLang,
          answerMode,
        })
        setMessages(prev => {
          const filtered = prev.filter(m => m.id !== assistantId)
          return [...filtered, {
            id: assistantId, role: 'assistant',
            text: res.data.answer || 'Ошибка',
            sources: res.data.sources || [],
            related: res.data.related || [],
            searchMeta: res.data.searchMeta || null,
          }]
        })
        if (res.data.chatId) { setChatId(res.data.chatId); chatIdRef.current = res.data.chatId }
        loadChatList()
      } catch (err) {
        setMessages(prev => [...prev.filter(m => m.id !== assistantId), { id: assistantId, role: 'assistant', text: `Ошибка: ${err?.response?.data?.message || ''}` }])
      }
      setLoading(false)
    }
  }

  // Auto-resume interrupted response after loadChat detects missing assistant reply
  useEffect(() => {
    if (pendingResumeRef.current && !loading && !streaming) {
      const { text, msgs } = pendingResumeRef.current
      pendingResumeRef.current = null
      sendMessage(text, msgs)
    }
  }, [messages])

  const handleSubmit = (e) => { e.preventDefault(); sendMessage(input) }
  const isEmptyChat = messages.length === 0

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-background relative z-[60]">
      <div className="absolute inset-0 hero-pattern opacity-[0.35] -z-10 pointer-events-none" />
      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 bg-black/20 z-10 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <div className={cn(
        "border-r border-border bg-card flex flex-col transition-all duration-300 shrink-0 z-20",
        sidebarOpen ? "w-64 fixed lg:relative inset-y-0 left-0 lg:inset-auto" : "w-0 overflow-hidden"
      )}>
        <div className="px-3 pt-4 pb-3 border-b border-border space-y-3">
          <Link to="/" className="flex items-center px-1" title="CiteX">
            <img src={BRAND.logo} alt={BRAND.name} className="h-9 w-auto" />
          </Link>
          <button onClick={startNewChat} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-dark shadow-sm hover:shadow transition-all">
            <Plus className="w-4 h-4" /> {pick(lang, 'Новый чат', 'Yangi chat', 'New chat')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-1">
          {chatList.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground px-4">
              <MessageCircle className="w-6 h-6 mb-2 opacity-20" />
              <p className="text-xs text-center">{pick(lang, 'Нет чатов', 'Chatlar yo\'q', 'No chats')}</p>
            </div>
          ) : chatList.map(c => (
            <button
              key={c.id}
              onClick={() => loadChat(c.id)}
              className={cn(
                'w-full text-left px-4 py-2.5 rounded-lg hover:bg-muted/60 transition-colors flex items-center gap-2.5 group text-sm',
                chatId === c.id ? 'bg-primary/10' : ''
              )}
            >
              <MessageCircle className="w-4 h-4 text-muted-foreground shrink-0" />
              <span className="flex-1 truncate text-foreground">{c.title}</span>
              <button
                onClick={(e) => deleteChat(c.id, e)}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-500 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </button>
          ))}
        </div>

        <div className="p-3 border-t border-border">
          <Link to="/" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> {pick(lang, 'На сайт', 'Saytga', 'To site')}
          </Link>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 sm:px-6 py-3 border-b border-border bg-card">
          <button onClick={() => setSidebarOpen(s => !s)} className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors" title={pick(lang, 'Чаты', 'Chatlar', 'Chats')}>
            <MessageCircle className="w-4 h-4" />
          </button>
          <Link to="/" className="flex items-center gap-2.5 flex-1 min-w-0" title="CiteX">
            <img src={BRAND.logo} alt={BRAND.name} className="h-8 w-auto shrink-0" />
            <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold whitespace-nowrap">{pick(lang, 'AI Ассистент', 'AI yordamchi', 'AI Assistant')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" title="online" />
          </Link>

          {/* Today's token usage */}
          {tokenStats && (() => {
            const used = tokenStats.requestsToday || 0
            const quota = tokenStats.requestsQuota
            const isPro = quota == null
            const pct = isPro ? 0 : Math.min(100, Math.round((used / Math.max(1, quota)) * 100))
            const color = isPro ? 'text-emerald-600 bg-emerald-500/10'
              : pct > 90 ? 'text-rose-600 bg-rose-500/10'
              : pct > 70 ? 'text-amber-600 bg-amber-500/10'
              : 'text-primary bg-primary/10'
            return (
              <div className={cn('hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium', color)}
                   title={pick(lang,
                     `Запросов сегодня: ${used}${quota ? ` / ${quota}` : ' (безлимит)'}`,
                     `Bugungi so'rovlar: ${used}${quota ? ` / ${quota}` : ' (cheksiz)'}`,
                     `Requests today: ${used}${quota ? ` / ${quota}` : ' (unlimited)'}`)}>
                <Sparkles className="w-3 h-3" />
                <span>{used}{!isPro && <span className="opacity-60"> / {quota}</span>} <span className="opacity-60">{pick(lang, 'запр.', "so'rov", 'req.')}</span></span>
                {!isPro && (
                  <span className="ml-1 w-10 h-1 rounded-full bg-current/20 overflow-hidden">
                    <span className="block h-full bg-current transition-all" style={{ width: `${pct}%` }} />
                  </span>
                )}
              </div>
            )
          })()}
          {/* Quick nav to other tools (размер шрифта перенесён в полосу настроек у ввода) */}
          <Link
            to="/plagiarism"
            className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-amber-600 hover:bg-amber-500/10 transition-colors"
            title={pick(lang, 'Проверка заимствований', 'O\'xshashlik tekshiruvi', 'Plagiarism check')}
            aria-label={pick(lang, 'Проверка заимствований', 'O\'xshashlik tekshiruvi', 'Plagiarism check')}
          >
            <Search className="w-4 h-4" />
          </Link>
          <Link to="/" className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors" title={pick(lang, 'Главная', 'Bosh sahifa', 'Home')}>
            <X className="w-4 h-4" />
          </Link>
        </div>

        {/* Messages */}
        <div ref={containerRef} className="flex-1 overflow-y-auto scroll-smooth">
          {isEmptyChat ? (
            /* Welcome screen */
            <div className="relative flex flex-col items-center justify-center h-full px-4 text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center mb-6 shadow-lg shadow-primary/20">
                <Sparkles className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-tight">
                {pick(lang, 'CiteX ИИ-ассистент', 'CiteX AI-yordamchi', 'CiteX AI Assistant')}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-muted-foreground max-w-md">
                {pick(lang,
                  'Задайте вопрос — ответ на основе 600 000+ статей и OpenAlex (250M+), со ссылками на источники.',
                  'Savol bering — javob 600 000+ maqola va OpenAlex (250M+) asosida, manbalarga havolalar bilan.',
                  'Ask a question — the answer is based on 600,000+ articles and OpenAlex (250M+), with links to sources.')}
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 max-w-xl">
                {(SUGGESTIONS[lang] || SUGGESTIONS.ru).map(s => (
                  <button
                    key={s.text}
                    onClick={() => sendMessage(s.text)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border bg-card/70 backdrop-blur-sm hover:border-primary/40 hover:bg-card hover:shadow-sm text-sm text-foreground transition-all"
                  >
                    <span>{s.icon}</span>
                    <span className="leading-snug">{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-6">
              {messages.map((msg) => (
                <div key={msg.id} style={{ animation: 'msgFadeIn 0.3s ease-out' }}>
                  {msg.role === 'user' ? (
                    /* User message */
                    <div ref={lastUserRef} className="flex items-start gap-3 scroll-mt-4">
                      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-3.5 h-3.5 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">{pick(lang, 'Вы', 'Siz', 'You')}</p>
                        <div className="inline-block rounded-2xl rounded-tl-md bg-muted px-4 py-2.5 text-foreground" style={{ fontSize: fontScale + 'px' }}>{msg.text}</div>
                      </div>
                    </div>
                  ) : (
                    /* Assistant message */
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-3.5 h-3.5 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-primary mb-1.5">CiteX AI</p>

                        {/* Search transparency */}
                        {msg.searchMeta && (
                          <details className="mb-3 text-[10px]">
                            <summary className="text-muted-foreground cursor-pointer select-none hover:text-primary list-none flex items-center gap-1">
                              <Search className="w-3 h-3" />
                              {pick(lang, 'Стратегия поиска', 'Qidiruv strategiyasi', 'Search strategy')}
                              <svg className="w-2.5 h-2.5 ml-1" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd"/></svg>
                            </summary>
                            <div className="mt-1.5 p-2 rounded-md bg-muted/30 border border-border/30 space-y-1 text-muted-foreground">
                              {msg.searchMeta.keywords?.length > 0 && (
                                <div><span className="font-medium">{pick(lang, 'Ключевые слова', 'Kalit sozlar', 'Keywords')}:</span> {msg.searchMeta.keywords.join(', ')}</div>
                              )}
                              <div><span className="font-medium">{pick(lang, 'Базы', 'Bazalar', 'Databases')}:</span> {msg.searchMeta.databases?.join(', ') || '-'}</div>
                              <div><span className="font-medium">{pick(lang, 'Найдено', 'Topildi', 'Found')}:</span> {msg._retrievedCount || msg.searchMeta.totalFound || 0}{msg.text ? <> | <span className="font-medium">{pick(lang, 'Процитировано', 'Iqtibos keltirildi', 'Cited')}:</span> {new Set((msg.text.match(/\[(\d+)\]/g) || [])).size}</> : (streaming ? <> | <span className="animate-pulse">{pick(lang, 'Анализирую...', 'Tahlil qilmoqda...', 'Analyzing...')}</span></> : '')}</div>
                            </div>
                          </details>
                        )}

                        <div
                          className="text-foreground/90 leading-[1.7] tracking-[-0.01em] [&_h3]:text-[1.15em] [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h4]:text-[1.05em] [&_h4]:font-semibold [&_h4]:text-foreground [&_h4]:mt-3 [&_h4]:mb-1 [&_strong]:font-medium [&_strong]:text-foreground [&_li]:my-0.5 [&_li]:text-foreground/80 [&_code]:text-[0.85em] [&_p]:my-0"
                          style={{ fontSize: fontScale + 'px', ...(streaming && msg.id === messages[messages.length - 1]?.id ? { willChange: 'contents' } : {}) }}
                          dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.text) }}
                        />

                        {/* Source tabs */}
                        {msg.sources?.length > 0 && (() => {
                          return (<>
                          <div className="mt-4 border border-border/50 rounded-lg overflow-hidden">
                            {msg.sources.length > 0 && (<>
                            <div className="flex border-b border-border/50 bg-muted/20 items-center justify-between">
                              <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-primary">
                                <FileText className="w-3 h-3" />
                                {pick(lang, 'Источники', 'Manbalar', 'Sources')} ({msg.sources.length})
                              </div>
                              {(plan.tier === 'pro' || plan.tier === 'premium') ? (
                                <button onClick={() => exportBibliography(msg.sources, isUz)} className="flex items-center gap-1 px-3 py-1.5 text-[11px] text-muted-foreground hover:text-primary transition-colors" title={pick(lang, 'Скачать библиографию (BibTeX)', 'Bibliografiyani yuklab olish (BibTeX)', 'Download bibliography (BibTeX)')}>
                                  <Download className="w-3 h-3" /> {pick(lang, 'Библиография', 'Bibliografiya', 'Bibliography')}
                                </button>
                              ) : (
                                <Link to="/pricing" className="flex items-center gap-1 px-3 py-1.5 text-[11px] text-muted-foreground/40 hover:text-amber-600 transition-colors" title={pick(lang, 'Экспорт — с тарифа Pro', 'Pro tarifdan', 'Export — on Pro plan')}>
                                  <Lock className="w-3 h-3" /> {pick(lang, 'Библиография', 'Bibliografiya', 'Bibliography')}
                                </Link>
                              )}
                            </div>
                            <div className="p-2 space-y-1">
                              {msg.sources.map((s, i) => {
                                const badge = SOURCE_BADGES[s.source] || SOURCE_BADGES.CiteX
                                const BadgeIcon = badge.icon
                                const isLocal = (s.source || 'CiteX') === 'CiteX'
                                // Свои журналы хостим легально → отдаём PDF. Внешние источники
                                // (scholarly/OpenAlex/UniLibrary) — только ССЫЛКА на первоисточник,
                                // мы индекс, а не распространитель чужих полных текстов.
                                const sourceUrl = s.url || (s.doi ? `https://doi.org/${String(s.doi).replace(/^https?:\/\/doi\.org\//, '')}` : (s.id ? `/articles/${s.id}` : null))
                                const dlUrl = isLocal ? (s.pdfUrl || s.url || (s.id ? `/articles/${s.id}` : null)) : null
                                const dlAllowed = plan.tier === 'pro' || (plan.tier === 'standard' && isLocal)
                                // Внешний источник + тариф не позволяет открыть → заголовок ведёт на /pricing
                                // (модель «видно, но открыть нельзя»). Свои (local) статьи открываются всем.
                                const externalLocked = !isLocal && !dlAllowed
                                const titleHref = externalLocked ? '/pricing' : (s.url || (s.id ? `/articles/${s.id}` : '#'))
                                return (
                                  <div key={i} className="flex items-start gap-2.5 px-2.5 py-2 rounded-md hover:bg-muted/40 transition-all group">
                                    <span className="text-[11px] font-bold text-primary/60 mt-0.5 w-4 shrink-0">{i + 1}</span>
                                    <a href={titleHref} target={externalLocked ? '_self' : '_blank'} rel="noopener noreferrer" className="flex-1 min-w-0"
                                       title={externalLocked ? pick(lang, 'Открыть источник — на тарифе Pro', 'Manbani ochish — Pro tarifda', 'Open source — on Pro plan') : undefined}>
                                      <p className="text-[12px] font-medium text-foreground group-hover:text-primary transition-colors line-clamp-1 flex items-center gap-1">
                                        {externalLocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}{s.title}</p>
                                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                        <span className={cn('inline-flex items-center gap-0.5 text-[9px] font-medium px-1 py-0.5 rounded', badge.color)}>
                                          <BadgeIcon className="w-2.5 h-2.5" />{badge.label}
                                        </span>
                                        {s.authors && <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">{s.authors}</span>}
                                        {s.year && <span className="text-[10px] text-muted-foreground">{s.year}</span>}
                                      </div>
                                    </a>
                                    {isLocal ? (
                                      dlUrl && (dlAllowed ? (
                                        <a href={dlUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 mt-0.5 p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors" title={pick(lang, 'Скачать', 'Yuklab olish', 'Download')}>
                                          <Download className="w-3.5 h-3.5" />
                                        </a>
                                      ) : (
                                        <Link to="/pricing" className="shrink-0 mt-0.5 p-1 rounded hover:bg-amber-500/10 text-muted-foreground/40 hover:text-amber-600 transition-colors" title={pick(lang, 'Скачивание — с тарифа Стандарт', "Yuklab olish — Standart tarifdan", 'Download — on Standard plan')}>
                                          <Lock className="w-3.5 h-3.5" />
                                        </Link>
                                      ))
                                    ) : (
                                      sourceUrl && (dlAllowed ? (
                                        <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 mt-0.5 p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors" title={pick(lang, 'Перейти к источнику', 'Manbaga o‘tish', 'Go to source')}>
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      ) : (
                                        <Link to="/pricing" className="shrink-0 mt-0.5 p-1 rounded hover:bg-amber-500/10 text-muted-foreground/40 hover:text-amber-600 transition-colors" title={pick(lang, 'Внешние источники — с тарифа Pro', "Tashqi manbalar — Pro tarifdan", 'External sources — on Pro plan')}>
                                          <Lock className="w-3.5 h-3.5" />
                                        </Link>
                                      ))
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                            </>)}
                            {msg.related?.length > 0 && (
                            <details className={msg.sources.length > 0 ? "border-t border-border/30" : ""}>
                              <summary className="flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium text-muted-foreground cursor-pointer select-none hover:text-primary list-none">
                                <Globe className="w-3 h-3" />
                                {pick(lang, 'Дополнительные материалы', "Qo'shimcha materiallar", 'Additional materials')} ({msg.related.length})
                                <svg className="w-3 h-3 ml-auto" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd"/></svg>
                              </summary>
                              <div className="p-2 space-y-1">
                                {msg.related.map((s, i) => {
                                  const badge = SOURCE_BADGES[s.source] || SOURCE_BADGES.CiteX
                                  const BadgeIcon = badge.icon
                                  return (
                                    <a key={i} href={s.url || (s.id ? `/articles/${s.id}` : '#')} target="_blank" rel="noopener noreferrer"
                                      className="flex items-start gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-muted/40 transition-all group">
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[11px] text-foreground/70 group-hover:text-primary line-clamp-1">{s.title}</p>
                                        <span className={cn('inline-flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded mt-0.5', badge.color)}>
                                          <BadgeIcon className="w-2 h-2" />{badge.label} {s.year || ''}
                                        </span>
                                      </div>
                                    </a>
                                  )
                                })}
                              </div>
                            </details>
                            )}
                          </div>
                          </>)
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {(loading || (streaming && thinking)) && (
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-white" />
                  </div>
                  <div className="py-2 max-w-full">
                    {thinking ? (
                      <details open className="text-[11px]">
                        <summary className="text-muted-foreground cursor-pointer select-none flex items-center gap-1.5 hover:text-primary">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {pick(lang, 'Анализирую...', 'Tahlil qilmoqda...', 'Analyzing...')}
                        </summary>
                        <pre className="mt-1.5 p-2 rounded-md bg-muted/30 border border-border/30 text-muted-foreground whitespace-pre-wrap break-words max-h-40 overflow-y-auto text-[10px] leading-relaxed font-mono">{thinking}</pre>
                      </details>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          <span className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                          <span className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '150ms' }} />
                          <span className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '300ms' }} />
                        </div>
                        <span className="text-xs text-muted-foreground ml-1">{pick(lang, 'Думаю над вашим вопросом...', 'Savolingiz ustida o\'ylayapman...', 'Thinking about your question...')}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t border-border bg-card px-4 md:px-6 py-4">
          {/* Q&A settings strip */}
          <div className="max-w-3xl mx-auto mb-2 flex flex-nowrap sm:flex-wrap items-center gap-1.5 text-[11px] overflow-x-auto sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-4 px-4 sm:mx-0 sm:px-0">
            <label className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/40 transition-colors">
              <span className="text-muted-foreground">{pick(lang, 'Цитат.', 'Format', 'Format')}:</span>
              <select value={citationFormat} onChange={e => setCitationFormat(e.target.value)} className="bg-transparent outline-none font-medium text-foreground cursor-pointer">
                {CITATION_FORMATS.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/40 transition-colors">
              <span className="text-muted-foreground">{pick(lang, 'Мин.ист.', 'Min.manba', 'Min.src')}:</span>
              <select value={minRefs} onChange={e => setMinRefs(parseInt(e.target.value, 10))} className="bg-transparent outline-none font-medium text-foreground cursor-pointer">
                {[4,6,8,10,12,15,20].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/40 transition-colors">
              <span className="text-muted-foreground">{pick(lang, 'Язык', 'Til', 'Language')}:</span>
              <select value={answerLang} onChange={e => setAnswerLang(e.target.value)} className="bg-transparent outline-none font-medium text-foreground cursor-pointer">
                {LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <label className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/40 transition-colors">
              <span className="text-muted-foreground">{pick(lang, 'Стиль', 'Uslub', 'Style')}:</span>
              <select value={answerMode} onChange={e => setAnswerMode(e.target.value)} className="bg-transparent outline-none font-medium text-foreground cursor-pointer">
                <option value="academic">{pick(lang, 'Академический', 'Akademik', 'Academic')}</option>
                <option value="popular">{pick(lang, 'Популярный', 'Soddalashtirilgan', 'Popular')}</option>
              </select>
            </label>
            {/* Размер шрифта — здесь, а не в шапке (на мобиле не налезает) */}
            <div className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-3 py-1.5 rounded-full bg-card border border-border">
              <span className="text-muted-foreground">{pick(lang, 'Шрифт', 'Shrift', 'Font')}:</span>
              <button type="button" onClick={() => setFontScale(s => Math.max(13, s - 1))} className="px-1 text-muted-foreground hover:text-foreground transition-colors" title={pick(lang, 'Меньше', 'Kichraytirish', 'Smaller')} aria-label="A minus">A−</button>
              <span className="tabular-nums text-foreground select-none min-w-[1.1rem] text-center">{fontScale}</span>
              <button type="button" onClick={() => setFontScale(s => Math.min(22, s + 1))} className="px-1 text-foreground font-semibold hover:text-primary transition-colors" title={pick(lang, 'Больше', 'Kattalashtirish', 'Larger')} aria-label="A plus">A+</button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto relative">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={pick(lang, 'Задайте вопрос...', 'Savol bering...', 'Ask a question...')}
              disabled={loading || streaming}
              className="w-full text-[16px] py-4 pl-5 sm:pl-6 pr-14 rounded-full border border-border bg-card text-foreground placeholder:text-muted-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all disabled:opacity-50"
            />
            {(loading || streaming) ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                title={pick(lang, 'Остановить', "To'xtatish", 'Stop')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
              >
                <Square className="w-3.5 h-3.5" fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-30"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
          <p className="text-[10px] text-muted-foreground text-center mt-2">
            {pick(lang,
              'CiteX AI ищет в базе 600K+ статей и OpenAlex (250M+ работ).',
              'CiteX AI 600K+ maqola va OpenAlex (250M+ ish) bazasida qidiradi.',
              'CiteX AI searches a database of 600K+ articles and OpenAlex (250M+ works).')}
          </p>
        </div>
      </div>
    </div>
  )
}
