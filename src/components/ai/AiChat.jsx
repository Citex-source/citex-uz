import { useState, useRef, useEffect, useCallback } from 'react'
import { MessageCircle, X, Send, Bot, User, Loader2, BookOpen, Plus, ChevronLeft, Trash2, Lock, ExternalLink, FileText, Maximize2 } from 'lucide-react'
import { useNavigate, Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { getUserPlan } from '../../utils/permissions'
import { useI18n, pick } from '../../i18n/index'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const INITIAL_MSGS = {
  ru: { id: 0, role: 'assistant', text: 'Привет! Я ассистент CiteX. Помогу найти статьи, журналы или авторов. Задайте вопрос!' },
  uz: { id: 0, role: 'assistant', text: 'Salom! Men CiteX yordamchisiman. Maqolalar, jurnallar yoki mualliflarni topishga yordam beraman. Savol bering!' },
}

const SUGGESTIONS_MAP = {
  ru: ['Найди статьи по педагогике', 'Что нового в медицине?', 'Исследования по экономике', 'Статьи про машинное обучение'],
  uz: ['Pedagogika bo\'yicha maqolalar', 'Tibbiyotda yangiliklar', 'Iqtisodiyot tadqiqotlari', 'Mashinali o\'qitish maqolalari'],
}

export function ChatWidget() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { lang } = useI18n()
  const plan = getUserPlan(user)
  const hasAccess = plan.canUseChat === true
  const INITIAL_MSG = INITIAL_MSGS[lang] || INITIAL_MSGS.ru
  const SUGGESTIONS = SUGGESTIONS_MAP[lang] || SUGGESTIONS_MAP.ru

  const [open, setOpen] = useState(false)
  const [view, setView] = useState('chat') // 'chat' | 'history'
  const [chatList, setChatList] = useState([])
  const [chatId, setChatId] = useState(null)
  const [messages, setMessages] = useState([INITIAL_MSG])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(true)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  // Focus input on open
  useEffect(() => {
    if (!open || view !== 'chat') return
    const t = setTimeout(() => inputRef.current?.focus(), 100)
    return () => clearTimeout(t)
  }, [open, view])

  // Scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Load chat list
  const loadChatList = useCallback(async () => {
    try {
      const res = await api.get('/chats')
      setChatList(res.data)
    } catch {
      // ignore
    }
  }, [])

  // Load specific chat messages
  const loadChat = useCallback(async (id) => {
    try {
      const res = await api.get(`/chats/${id}/messages`)
      const dbMessages = res.data.messages.map(m => ({
        id: m.id,
        role: m.role,
        text: m.text,
        sources: m.sources || [],
      }))
      setMessages([INITIAL_MSG, ...dbMessages])
      setChatId(id)
      setShowSuggestions(false)
      setView('chat')
    } catch {
      // Chat not found, start fresh
      startNewChat()
    }
  }, [])

  // Start new chat
  const startNewChat = () => {
    setChatId(null)
    setMessages([INITIAL_MSG])
    setShowSuggestions(true)
    setView('chat')
    setInput('')
  }

  // Delete chat
  const deleteChat = async (id, e) => {
    e.stopPropagation()
    try {
      await api.delete(`/chats/${id}`)
      setChatList(prev => prev.filter(c => c.id !== id))
      if (chatId === id) startNewChat()
    } catch {
      // ignore
    }
  }

  // Open history view
  const openHistory = () => {
    loadChatList()
    setView('history')
  }

  const sendMessage = async (text) => {
    if (!text.trim() || loading) return
    setShowSuggestions(false)

    const userMsg = { id: Date.now(), role: 'user', text: text.trim() }
    const updated = [...messages, userMsg]
    setMessages(updated)
    setInput('')
    setLoading(true)

    try {
      // Send conversation history (skip initial greeting)
      const history = updated
        .filter(m => m.id !== 0)
        .map(m => ({ role: m.role, text: m.text }))

      const res = await api.post('/rag/ask', { messages: history, chatId })
      const reply = {
        id: Date.now() + 1,
        role: 'assistant',
        text: res.data.answer || 'Не удалось получить ответ',
        sources: res.data.sources || [],
      }
      setMessages(prev => [...prev, reply])

      // Save chatId for subsequent messages
      if (res.data.chatId && !chatId) {
        setChatId(res.data.chatId)
      }
    } catch (err) {
      const errMsg = err?.response?.data?.message || 'Ошибка соединения с AI'
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: `Извините, произошла ошибка: ${errMsg}`,
      }])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  // Format date for chat list
  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    const now = new Date()
    const diff = now - d
    if (diff < 60000) return 'только что'
    if (diff < 3600000) return `${Math.floor(diff / 60000)} мин назад`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} ч назад`
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
  }

  return (
    <>
      {/* FAB button */}
      <button
        onClick={() => setOpen(o => !o)}
        className={cn(
          'fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300',
          open
            ? 'bg-card text-foreground border border-border'
            : 'bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-110'
        )}
        aria-label="Открыть чат"
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>

      {/* Chat panel */}
      <div
        className={cn(
          'fixed bottom-24 right-6 z-50 w-[340px] sm:w-[380px] border border-border rounded-2xl shadow-2xl flex flex-col transition-all duration-300 origin-bottom-right',
          open ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none'
        )}
        style={{ maxHeight: '520px', background: 'var(--card)' }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-primary rounded-t-2xl">
          {view === 'history' && (
            <button
              onClick={() => setView('chat')}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-primary-foreground/70 hover:bg-primary-foreground/15 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-primary-foreground/20 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-primary-foreground">
              {view === 'history' ? pick(lang, 'История чатов', 'Chat tarixi', 'Chat history') : 'CiteX AI'}
            </div>
            {view === 'chat' && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                <span className="text-xs text-primary-foreground/70">Онлайн</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1">
            {hasAccess && view === 'chat' && (
              <>
                <Link
                  to="/ai-chat"
                  onClick={() => setOpen(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-primary-foreground/70 hover:bg-primary-foreground/15 transition-colors"
                  title="Открыть полный чат"
                >
                  <Maximize2 className="w-4 h-4" />
                </Link>
                <button
                  onClick={openHistory}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-primary-foreground/70 hover:bg-primary-foreground/15 transition-colors"
                  title="История чатов"
                >
                  <MessageCircle className="w-4 h-4" />
                </button>
                <button
                  onClick={startNewChat}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-primary-foreground/70 hover:bg-primary-foreground/15 transition-colors"
                  title={pick(lang, 'Новый чат', 'Yangi chat', 'New chat')}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-primary-foreground/70 hover:bg-primary-foreground/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paywall */}
        {!hasAccess && (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <Lock className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-base font-semibold text-foreground mb-2">Доступ по подписке</h3>
            <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
              {pick(lang, 'AI-ассистент доступен для пользователей с активной подпиской.', 'AI yordamchi aktiv obuna foydalanuvchilari uchun.', 'The AI assistant is available to users with an active subscription.')}
            </p>
            <button
              onClick={() => { setOpen(false); navigate('/pricing') }}
              className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              {pick(lang, 'Оформить подписку', 'Obuna rasmiylashtirish', 'Subscribe')}
            </button>
          </div>
        )}

        {/* History view */}
        {hasAccess && view === 'history' && (
          <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: '420px' }}>
            {chatList.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
                <MessageCircle className="w-8 h-8 mb-2 opacity-40" />
                <p className="text-sm">Нет сохранённых чатов</p>
              </div>
            ) : (
              <div className="py-2">
                {chatList.map(c => (
                  <button
                    key={c.id}
                    onClick={() => loadChat(c.id)}
                    className={cn(
                      'w-full text-left px-4 py-3 hover:bg-muted/60 transition-colors flex items-center gap-3 group',
                      chatId === c.id && 'bg-muted/40'
                    )}
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground truncate">{c.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{formatDate(c.updatedAt)}</div>
                    </div>
                    <button
                      onClick={(e) => deleteChat(c.id, e)}
                      className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-500/10 transition-all"
                      title="Удалить чат"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </button>
                ))}
              </div>
            )}
            {/* New chat button at bottom */}
            <div className="px-4 py-3 border-t border-border">
              <button
                onClick={startNewChat}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                {pick(lang, 'Новый чат', 'Yangi chat', 'New chat')}
              </button>
            </div>
          </div>
        )}

        {/* Chat view */}
        {hasAccess && view === 'chat' && (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-0" style={{ maxHeight: '320px' }}>
              {messages.map(msg => (
                <div key={msg.id}>
                  <div className={cn('flex items-end gap-2', msg.role === 'user' ? 'flex-row-reverse' : '')}>
                    <div className={cn(
                      'w-7 h-7 rounded-full flex items-center justify-center shrink-0',
                      msg.role === 'assistant' ? 'bg-primary/15' : 'bg-muted'
                    )}>
                      {msg.role === 'assistant'
                        ? <Bot className="w-4 h-4 text-primary" />
                        : <User className="w-4 h-4 text-muted-foreground" />
                      }
                    </div>
                    <div
                      className={cn(
                        'max-w-[78%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap',
                        msg.role === 'assistant'
                          ? 'bg-muted/70 text-foreground rounded-bl-sm border border-border'
                          : 'bg-primary text-primary-foreground rounded-br-sm'
                      )}
                    >
                      {msg.text}
                    </div>
                  </div>
                  {/* Sources */}
                  {msg.sources?.length > 0 && (
                    <div className="ml-9 mt-1.5 space-y-1">
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <FileText className="w-3 h-3" />
                        <span>{pick(lang, 'Источники', 'Manbalar', 'Sources')} ({msg.sources.length})</span>
                      </div>
                      {msg.sources.slice(0, 4).map((s, i) => (
                        <a
                          key={i}
                          href={s.url || `/articles/${s.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/5 border border-border/50 hover:border-primary/30 hover:bg-primary/10 transition-colors group"
                        >
                          <ExternalLink className="w-3 h-3 mt-0.5 text-muted-foreground group-hover:text-primary shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-foreground truncate leading-tight">{s.title}</div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {s.authors}{s.journal ? ` — ${s.journal}` : ''}
                            </div>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-end gap-2">
                  <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-primary" />
                  </div>
                  <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-3">
                    <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                  </div>
                </div>
              )}

              {/* Suggestions */}
              {showSuggestions && messages.length === 1 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {SUGGESTIONS.map(s => (
                    <button
                      key={s}
                      onClick={() => sendMessage(s)}
                      className="text-xs px-3 py-1.5 rounded-full border border-border bg-muted/50 text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2 px-4 py-3 border-t border-border">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder={pick(lang, 'Напишите сообщение...', 'Xabar yozing...', 'Type a message...')}
                disabled={loading}
                className="flex-1 text-sm py-2 px-3 rounded-xl border border-border bg-muted/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </>
  )
}
