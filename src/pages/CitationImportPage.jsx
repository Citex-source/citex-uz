import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Loader2, Quote, Copy, Check, AlertTriangle, ExternalLink, BookOpen,
  Sparkles, Languages, ChevronDown, ChevronUp,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

const cn = (...c) => c.filter(Boolean).join(' ')

const STYLES = [
  { v: 'apa7', label: 'APA 7' },
  { v: 'gost', label: 'ГОСТ Р 7.0.5' },
  { v: 'chicago', label: 'Chicago' },
  { v: 'mla', label: 'MLA 9' },
  { v: 'harvard', label: 'Harvard' },
  { v: 'vancouver', label: 'Vancouver' },
]

const SOURCE_TYPES = [
  { v: 'article',         label: 'Статьи CiteX' },
  { v: 'scholarly',       label: 'Зарубежные публикации' },
  { v: 'legal_judgment',  label: 'Судебная практика' },
  { v: 'legal_normative', label: 'НПА' },
  { v: 'patent',          label: 'Патенты' },
  { v: 'book',            label: 'Монографии' },
]

const LANGUAGES = [
  { v: 'ru', label: 'Русский' },
  { v: 'en', label: 'English' },
  { v: 'uz', label: 'Узбекский' },
  { v: 'tr', label: 'Türkçe' },
  { v: 'de', label: 'Deutsch' },
]

const PERIODS = [
  { v: 'all', label: 'Без ограничения' },
  { v: '5y',  label: 'Не старше 5 лет' },
  { v: '10y', label: 'Не старше 10 лет' },
  { v: '20y', label: 'Не старше 20 лет' },
]

const RELATION_LABELS = {
  supports:    { label: 'Подтверждает',           color: 'bg-emerald-500/15 text-emerald-700' },
  qualifies:   { label: 'Уточняет',                color: 'bg-blue-500/15 text-blue-700' },
  limits:      { label: 'Ограничивает',            color: 'bg-amber-500/15 text-amber-700' },
  contradicts: { label: 'Противоречит',            color: 'bg-rose-500/15 text-rose-700' },
  disputes:    { label: 'Указывает на спорность',  color: 'bg-violet-500/15 text-violet-700' },
}

const RECOMMENDATION_LABEL = {
  direct_quote: { label: 'Доступна прямая цитата',  color: 'bg-emerald-100 text-emerald-800' },
  paraphrase:   { label: 'Рекомендуется парафраз',  color: 'bg-blue-100 text-blue-800' },
  no_match:     { label: 'Подходящих источников нет', color: 'bg-rose-100 text-rose-800' },
}


export default function CitationImportPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  // Form
  const [text, setText]                   = useState('')
  const [citationStyle, setCitationStyle] = useState('apa7')
  const [domain, setDomain]               = useState('')
  const [sourceTypes, setSourceTypes]     = useState([])
  const [languages, setLanguages]         = useState([])
  const [period, setPeriod]               = useState('all')
  const [claimLang, setClaimLang]         = useState('ru')
  const [topKPerClaim, setTopKPerClaim]   = useState(5)
  const [researchQuestion, setResearchQuestion] = useState('')
  const [showAdvanced, setShowAdvanced]   = useState(false)

  // Result
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [result, setResult]   = useState(null)
  const [copiedKey, setCopiedKey] = useState(null)

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Импорт цитат</h1>
        <p className="mb-6 text-muted-foreground">Чтобы воспользоваться функцией, войдите в аккаунт.</p>
        <button onClick={() => navigate('/login')} className="px-6 py-3 bg-primary text-primary-foreground rounded-md">
          Войти
        </button>
      </div>
    )
  }

  const toggleSt = (v) => setSourceTypes(sourceTypes.includes(v)
    ? sourceTypes.filter(x => x !== v) : [...sourceTypes, v])
  const toggleLang = (v) => setLanguages(languages.includes(v)
    ? languages.filter(x => x !== v) : [...languages, v])

  const submit = async () => {
    setError(''); setResult(null)
    if (!text.trim() || text.trim().length < 10) {
      setError('Введите тезис или абзац минимум на 10 символов')
      return
    }
    setLoading(true)
    try {
      const r = await api.post('/rag/citation-import', {
        text: text.trim(),
        claim_lang: claimLang,
        citation_style: citationStyle,
        domain: domain || null,
        source_types: sourceTypes,
        languages,
        period,
        top_k_per_claim: parseInt(topKPerClaim, 10) || 5,
        research_question: researchQuestion.trim() || null,
      })
      setResult(r.data)
    } catch (e) {
      setError(e?.response?.data?.message || e.message || 'Ошибка запроса')
    } finally {
      setLoading(false)
    }
  }

  const copyText = async (key, str) => {
    if (!str) return
    try {
      await navigator.clipboard.writeText(str)
    } catch {
      // фолбэк для контекстов без Clipboard API / при отказе прав — иначе была unhandled-ошибка
      try {
        const ta = document.createElement('textarea')
        ta.value = str; ta.style.position = 'fixed'; ta.style.opacity = '0'
        document.body.appendChild(ta); ta.focus(); ta.select()
        document.execCommand('copy'); document.body.removeChild(ta)
      } catch { /* noop */ }
    }
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <Quote className="w-4 h-4" />
          Подбор доказательных цитат
        </div>
        <h1 className="text-3xl font-bold">Импорт цитат</h1>
        <p className="text-muted-foreground mt-2 max-w-3xl">
          Вставьте тезис или абзац — система разобьёт его на отдельные утверждения,
          найдёт в проверенных источниках доказательные фрагменты и предложит
          <strong> прямую цитату или парафраз</strong> с готовой ссылкой
          в выбранном стиле. Никаких выдуманных цитат — только дословные совпадения
          из реальных источников.
        </p>
      </div>

      <div className="space-y-4 bg-card border rounded-xl p-5">
        <div>
          <label className="block text-sm font-medium mb-1">
            Ваш тезис, абзац или раздел <span className="text-red-500">*</span>
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Например: Семантический анализ позволяет выявлять смысловые совпадения между академическими текстами даже при отсутствии дословного копирования."
            rows={5}
            className="w-full p-3 border rounded-md bg-background"
          />
          <div className="text-xs text-muted-foreground mt-1">
            {text.length} символов · до 8000
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Вопрос или тема исследования <span className="text-muted-foreground font-normal">(необязательно)</span>
          </label>
          <input
            type="text"
            value={researchQuestion}
            onChange={(e) => setResearchQuestion(e.target.value)}
            placeholder="Например: Применение искусственного интеллекта в медицинской диагностике"
            maxLength={500}
            className="w-full p-3 border rounded-md bg-background"
          />
          <div className="text-xs text-muted-foreground mt-1">
            Сместит поиск источников под вашу тему — выше релевантность.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Стиль цитирования</label>
            <select value={citationStyle} onChange={(e) => setCitationStyle(e.target.value)}
              className="w-full p-2 border rounded-md bg-background">
              {STYLES.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Язык вашего текста</label>
            <select value={claimLang} onChange={(e) => setClaimLang(e.target.value)}
              className="w-full p-2 border rounded-md bg-background">
              <option value="ru">Русский</option>
              <option value="en">English</option>
              <option value="uz">Узбекский</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Цитат на тезис</label>
            <input type="number" min="1" max="10" value={topKPerClaim}
              onChange={(e) => setTopKPerClaim(e.target.value)}
              className="w-full p-2 border rounded-md bg-background" />
          </div>
        </div>

        <button onClick={() => setShowAdvanced(s => !s)}
          className="flex items-center gap-1 text-sm text-primary hover:underline">
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          {showAdvanced ? 'Скрыть' : 'Расширенные параметры'}
        </button>

        {showAdvanced && (
          <div className="space-y-4 p-4 bg-muted/30 rounded-md">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Область знаний</label>
                <input value={domain} onChange={(e) => setDomain(e.target.value)}
                  placeholder="право / медицина / экономика..."
                  className="w-full p-2 border rounded-md bg-background" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Период</label>
                <select value={period} onChange={(e) => setPeriod(e.target.value)}
                  className="w-full p-2 border rounded-md bg-background">
                  {PERIODS.map(p => <option key={p.v} value={p.v}>{p.label}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Языки источников (пусто = все)</label>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map(l => (
                  <button key={l.v} onClick={() => toggleLang(l.v)}
                    className={cn(
                      'inline-flex items-center gap-1 px-3 py-1 border rounded-full text-sm',
                      languages.includes(l.v) ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                    )}>
                    <Languages className="w-3 h-3" /> {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Типы источников (пусто = все)</label>
              <div className="flex flex-wrap gap-2">
                {SOURCE_TYPES.map(st => (
                  <button key={st.v} onClick={() => toggleSt(st.v)}
                    className={cn(
                      'inline-flex items-center gap-1 px-3 py-1 border rounded-full text-sm',
                      sourceTypes.includes(st.v) ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                    )}>
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={submit} disabled={loading || !text.trim()}
            className="flex-1 md:flex-initial px-6 py-3 bg-primary text-primary-foreground rounded-md font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Анализирую и ищу цитаты...' : 'Найти цитаты'}
          </button>
        </div>

        {error && <div className="p-3 bg-red-500/10 text-red-700 rounded-md text-sm">{error}</div>}
      </div>

      {/* Result */}
      {result && (
        <div className="mt-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold">
              Разобрано {result.total_claims} утверждений · найдено {result.total_evidence} доказательств
            </h2>
            {result.took_ms != null && (
              <p className="text-sm text-muted-foreground">{result.took_ms} мс</p>
            )}
          </div>

          {Array.isArray(result.soft_warnings) && result.soft_warnings.map((w, i) => (
            <div key={i} className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-3 flex gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{w.message || w}</span>
            </div>
          ))}

          {result.claims.map((claim, ci) => {
            const rec = RECOMMENDATION_LABEL[claim.recommendation] || RECOMMENDATION_LABEL.no_match
            return (
              <div key={ci} className="border rounded-xl p-4 bg-card">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex-1">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                      Утверждение #{ci + 1}
                    </div>
                    <div className="text-base font-medium leading-relaxed">{claim.claim_text}</div>
                  </div>
                  <span className={cn('text-xs px-2 py-1 rounded-full font-medium whitespace-nowrap', rec.color)}>
                    {rec.label}
                  </span>
                </div>

                {(() => {
                  const STANCE_BLOCKS = [
                    { key: 'supports',    title: 'Подтверждают',            hint: 'прямо поддерживают тезис' },
                    { key: 'contradicts', title: 'Опровергают / критикуют', hint: 'спорят или предлагают иной подход' },
                    { key: 'qualifies',   title: 'Уточняют / ограничивают', hint: 'показывают условия и оговорки' },
                  ]
                  const grp = claim.evidence_by_stance || {}
                  const getItems = (k) => grp[k] || (claim.evidence || []).filter(e => e.relation === k)
                  const totalEv = STANCE_BLOCKS.reduce((s, b) => s + getItems(b.key).length, 0)
                  if (totalEv === 0) {
                    return (
                      <div className="text-sm text-muted-foreground italic">
                        Подходящих источников не найдено. По текущей базе точные цитаты к этому
                        тезису отсутствуют — это честнее, чем подставлять нерелевантные источники.
                      </div>
                    )
                  }
                  return STANCE_BLOCKS.map(blk => {
                    const items = getItems(blk.key)
                    if (!items.length) return null
                    const blkColor = (RELATION_LABELS[blk.key] || RELATION_LABELS.supports).color
                    return (
                      <div key={blk.key} className="mb-4">
                        <div className="text-xs font-semibold mb-2 flex items-center gap-2 flex-wrap">
                          <span className={cn('px-2 py-0.5 rounded-full', blkColor)}>{blk.title} · {items.length}</span>
                          <span className="text-muted-foreground font-normal">{blk.hint}</span>
                        </div>
                        <div className="space-y-3">
                  {items.map((ev, ei) => {
                    const rel = RELATION_LABELS[ev.relation] || RELATION_LABELS.supports
                    const src = ev.source || {}
                    const keyDQ = `${ci}-${blk.key}-${ei}-dq`
                    const keyPP = `${ci}-${blk.key}-${ei}-pp`
                    return (
                      <div key={ei} className="border rounded-lg p-3 bg-background">
                        <div className="flex items-center gap-2 flex-wrap mb-2">
                          <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', rel.color)}>
                            {rel.label}
                          </span>
                          {ev.direct_quote && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                              ✓ verbatim match
                            </span>
                          )}
                          {ev.needs_translation && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                              <Languages className="w-3 h-3 inline mr-0.5" />
                              требуется перевод
                            </span>
                          )}
                          {(() => {
                            // «Читать статью»: приоритет — открытый доступ → source_url → DOI → OpenAlex/внутр.
                            const aid = src.article_id
                            const readUrl = src.oa_url || src.source_url
                              || (src.doi ? `https://doi.org/${src.doi}` : null)
                              || (typeof aid === 'string' && aid.startsWith('W') ? `https://openalex.org/${aid}` : null)
                              || (aid && /^\d+$/.test(String(aid)) ? `/articles/${aid}` : null)
                            if (!readUrl) return null
                            const internal = readUrl.startsWith('/')
                            const oa = !!(src.oa_url || src.has_oa)
                            return (
                              <a href={readUrl} target={internal ? undefined : '_blank'} rel="noreferrer"
                                 className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 font-medium">
                                <ExternalLink className="w-3 h-3" /> {oa ? 'Читать (открытый доступ)' : 'Читать статью'}
                              </a>
                            )
                          })()}
                        </div>

                        {/* Fragment / Direct quote */}
                        <div className="mb-2">
                          <div className="text-[11px] text-muted-foreground mb-0.5">
                            {ev.direct_quote ? 'Прямая цитата (verbatim из источника):' : 'Доказательный фрагмент:'}
                          </div>
                          <blockquote className={cn(
                            'border-l-2 pl-3 py-1 text-sm leading-relaxed',
                            ev.direct_quote ? 'border-emerald-400 bg-emerald-50/30' : 'border-border bg-muted/30'
                          )}>
                            {ev.direct_quote || ev.fragment}
                          </blockquote>
                        </div>

                        {/* Context */}
                        {(ev.context_before || ev.context_after) && (
                          <details className="text-xs text-muted-foreground mb-2">
                            <summary className="cursor-pointer hover:text-foreground">Показать контекст</summary>
                            <div className="mt-1 p-2 bg-muted/30 rounded text-[11px] italic">
                              {ev.context_before && <span>...{ev.context_before}</span>}
                              <span className="font-bold not-italic"> [{ev.direct_quote || '…'}] </span>
                              {ev.context_after && <span>{ev.context_after}...</span>}
                            </div>
                          </details>
                        )}

                        {/* Citation */}
                        <div className="text-xs leading-relaxed pb-2 border-b border-border/50">
                          <Sparkles className="w-3 h-3 inline mr-1 opacity-60" />
                          {src.citation}
                        </div>

                        {/* Warnings */}
                        {Array.isArray(ev.warnings) && ev.warnings.length > 0 && (
                          <div className="text-xs text-amber-600 mt-2 flex items-start gap-1">
                            <AlertTriangle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                            <span>{ev.warnings.map(w => w.message || w).join(' · ')}</span>
                          </div>
                        )}

                        {/* Insertion variants */}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {ev.insertion?.direct_quote && (
                            <button onClick={() => copyText(keyDQ, ev.insertion.direct_quote)}
                              className="px-2.5 py-1 text-xs border rounded hover:bg-emerald-50 hover:border-emerald-300 inline-flex items-center gap-1">
                              {copiedKey === keyDQ ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              {copiedKey === keyDQ ? 'Скопировано' : 'Прямая цитата'}
                            </button>
                          )}
                          <button onClick={() => copyText(keyPP, ev.insertion?.paraphrase)}
                            className="px-2.5 py-1 text-xs border rounded hover:bg-blue-50 hover:border-blue-300 inline-flex items-center gap-1">
                            {copiedKey === keyPP ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {copiedKey === keyPP ? 'Скопировано' : 'Парафраз с источником'}
                          </button>
                          <button onClick={() => copyText(`${ci}-${blk.key}-${ei}-c`, src.citation)}
                            className="px-2.5 py-1 text-xs border rounded hover:bg-muted inline-flex items-center gap-1">
                            <BookOpen className="w-3 h-3" /> APA-ссылка
                          </button>
                        </div>
                      </div>
                    )
                  })}
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
