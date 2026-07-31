import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Loader2, Download, FileText, BookOpen, Globe, Gavel, FileBadge, Lightbulb,
  Plus, X, ChevronDown, ChevronUp, Copy, Check, ExternalLink, AlertTriangle,
  Sparkles, Languages,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

const cn = (...c) => c.filter(Boolean).join(' ')

const WORK_TYPES = [
  { v: 'referat',    label: 'Реферат',                   count: 12 },
  { v: 'kursovaya',  label: 'Курсовая работа',           count: 25 },
  { v: 'article',    label: 'Научная статья',            count: 30 },
  { v: 'diploma',    label: 'Дипломная работа',          count: 60 },
  { v: 'master',     label: 'Магистерская диссертация',  count: 100 },
  { v: 'phd',        label: 'PhD-диссертация',           count: 175 },
]

const PERIODS = [
  { v: '5y',           label: 'Не старше 5 лет' },
  { v: '10y',          label: 'Не старше 10 лет' },
  { v: '20y',          label: 'Не старше 20 лет' },
  { v: 'mixed-70-30',  label: '70% свежих + 30% классики' },
  { v: 'all',          label: 'Без ограничения' },
]

const STYLES = [
  { v: 'apa7',      label: 'APA 7' },
  { v: 'gost',      label: 'ГОСТ Р 7.0.5-2008' },
  { v: 'chicago',   label: 'Chicago' },
  { v: 'mla',       label: 'MLA 9' },
  { v: 'harvard',   label: 'Harvard' },
  { v: 'vancouver', label: 'Vancouver' },
]

const SOURCE_TYPES = [
  { v: 'article',         label: 'Статьи CiteX',         icon: BookOpen },
  { v: 'scholarly',       label: 'Зарубежные публикации',    icon: Globe },
  { v: 'legal_judgment',  label: 'Судебная практика',        icon: Gavel },
  { v: 'legal_normative', label: 'НПА',                      icon: FileText },
  { v: 'patent',          label: 'Патенты',                  icon: FileBadge },
  { v: 'book',            label: 'Монографии',               icon: BookOpen },
]

const DOMAINS = [
  'Право', 'Экономика', 'Педагогика', 'Медицина',
  'Компьютерные науки', 'Социология', 'Государственное управление',
  'Психология', 'Биология', 'Физика', 'Математика', 'Лингвистика',
  'История', 'Философия', 'Политология',
]

const GEO_FOCUS = [
  { v: 'world', label: 'Весь мир' },
  { v: 'uz',    label: 'Узбекистан' },
  { v: 'ca',    label: 'Центральная Азия' },
  { v: 'ru',    label: 'Россия' },
  { v: 'eu',    label: 'Европа' },
  { v: 'us',    label: 'США' },
  { v: 'tr',    label: 'Турция' },
  { v: 'cn',    label: 'Китай' },
]

const LANGUAGES = [
  { v: 'ru', label: 'Русский' },
  { v: 'en', label: 'English' },
  { v: 'uz', label: 'Узбекский' },
  { v: 'tr', label: 'Türkçe' },
  { v: 'de', label: 'Deutsch' },
  { v: 'fr', label: 'Français' },
  { v: 'zh', label: '中文' },
]

const CLUSTER_COLORS = {
  'Статьи CiteX':           'bg-primary/10 text-primary border-primary/20',
  'Зарубежные публикации':       'bg-blue-500/10 text-blue-700 border-blue-200',
  'Судебная практика':           'bg-amber-500/10 text-amber-700 border-amber-200',
  'Нормативно-правовые акты':    'bg-violet-500/10 text-violet-700 border-violet-200',
  'Патенты':                     'bg-emerald-500/10 text-emerald-700 border-emerald-200',
  'Монографии':                  'bg-rose-500/10 text-rose-700 border-rose-200',
}

const RELEVANCE_BADGE = {
  high:   { label: 'Высокая',     color: 'bg-emerald-500/15 text-emerald-700' },
  medium: { label: 'Средняя',     color: 'bg-amber-500/15 text-amber-700' },
  aux:    { label: 'Вспомогат.',  color: 'bg-slate-500/15 text-slate-600' },
}

const STATUS_BADGE = {
  ready:          { label: 'Готов',          color: 'bg-emerald-500/15 text-emerald-700' },
  needs_review:   { label: 'Требует проверки', color: 'bg-amber-500/15 text-amber-700' },
  weak_relevance: { label: 'Слабая релевантность', color: 'bg-orange-500/15 text-orange-700' },
  incomplete:     { label: 'Неполный',       color: 'bg-red-500/15 text-red-700' },
}

const JURISDICTION_LABEL = {
  cis: 'СНГ', eu: 'ЕС', us: 'США', uk: 'Великобритания',
  cn: 'Китай', tr: 'Турция', jp: 'Япония',
  intl: 'Международ.', world: '—',
}

const READINESS_LABEL = {
  high:   { txt: 'Высокая готовность',   col: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  medium: { txt: 'Средняя готовность',   col: 'bg-amber-100 text-amber-800 border-amber-200' },
  low:    { txt: 'Низкая готовность',    col: 'bg-red-100 text-red-800 border-red-200' },
  empty:  { txt: 'Ничего не найдено',    col: 'bg-slate-100 text-slate-700 border-slate-200' },
}


export default function BibliographyPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  // Form state
  const [topic, setTopic]                 = useState('')
  const [workType, setWorkType]           = useState('article')
  const [researchQuestion, setResearchQ]  = useState('')
  const [aspects, setAspects]             = useState([])
  const [aspectInput, setAspectInput]     = useState('')
  const [keywords, setKeywords]           = useState([])
  const [keywordInput, setKeywordInput]   = useState('')
  const [period, setPeriod]               = useState('all')
  const [count, setCount]                 = useState(30)
  const [citationStyle, setCitationStyle] = useState('apa7')
  const [sourceTypes, setSourceTypes]     = useState([])
  const [domain, setDomain]               = useState('')
  const [geoFocus, setGeoFocus]           = useState('world')
  const [languages, setLanguages]         = useState([])
  const [includePatents, setIncludePatents] = useState(false)
  const [showAdvanced, setShowAdvanced]   = useState(false)
  const [groupMode, setGroupMode]         = useState('thematic')  // thematic | type | flat

  // Result
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [result, setResult]     = useState(null)
  const [copied, setCopied]     = useState(false)

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Подбор литературы по теме</h1>
        <p className="mb-6 text-muted-foreground">Чтобы воспользоваться функцией, войдите в аккаунт.</p>
        <button onClick={() => navigate('/login')} className="px-6 py-3 bg-primary text-primary-foreground rounded-md">
          Войти
        </button>
      </div>
    )
  }

  const addItem = (input, list, setList, setInput) => {
    const v = input.trim()
    if (v && !list.includes(v) && list.length < 20) {
      setList([...list, v])
      setInput('')
    }
  }
  const removeItem = (item, list, setList) => setList(list.filter(x => x !== item))
  const toggleLanguage = (v) => {
    setLanguages(languages.includes(v) ? languages.filter(x => x !== v) : [...languages, v])
  }

  const buildBody = () => ({
    topic: topic.trim(),
    work_type: workType,
    research_question: researchQuestion.trim() || null,
    aspects,
    keywords,
    period,
    count: parseInt(count, 10),
    citation_style: citationStyle,
    source_types: sourceTypes,
    domain: domain || null,
    geo_focus: geoFocus,
    languages,
    include_patents: includePatents,
  })

  const submit = async () => {
    setError(''); setResult(null)
    if (!topic.trim() || topic.trim().length < 3) {
      setError('Укажи тему (мин. 3 символа)')
      return
    }
    setLoading(true)
    try {
      const r = await api.post('/rag/bibliography', buildBody())
      setResult(r.data)
    } catch (e) {
      setError(e?.response?.data?.message || e.message || 'Ошибка запроса')
    } finally {
      setLoading(false)
    }
  }

  // Скачивание blob'а
  const saveBlob = (blob, ext) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `bibliography_${Date.now()}.${ext}`; a.click()
    URL.revokeObjectURL(url)
  }

  // Экспорт МГНОВЕННЫЙ — из уже сгенерированного result.exports, БЕЗ повторной
  // генерации на бэке (раньше каждый формат ре-считал RAG 24-40с → гонки/пустые файлы).
  const downloadFormat = (fmt) => {
    if (!result?.sources?.length) {
      setError('Сначала сгенерируйте библиографию (кнопка «Подобрать литературу»)')
      return
    }
    const ex = result.exports || {}
    try {
      if (fmt === 'docx') {
        if (!ex.docx_b64) { setError('DOCX недоступен — сгенерируйте заново'); return }
        const bin = atob(ex.docx_b64)
        const arr = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
        saveBlob(new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'docx')
        return
      }
      let content = '', mime = 'text/plain', ext = 'txt'
      if (fmt === 'bibtex')      { content = ex.bibtex_full || ''; mime = 'application/x-bibtex'; ext = 'bib' }
      else if (fmt === 'ris')    { content = ex.ris_full || ''; mime = 'application/x-research-info-systems'; ext = 'ris' }
      else if (fmt === 'json')   { content = JSON.stringify(result.sources, null, 2); mime = 'application/json'; ext = 'json' }
      else if (fmt === 'xlsx') {
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const rows = [['#', 'Авторы', 'Год', 'Название', 'Журнал', 'DOI']]
        result.sources.forEach((s, i) => rows.push([i + 1, s.authors || '', s.year || '', s.title || '', s.journal || s.journalName || '', s.doi || '']))
        content = '﻿' + rows.map(r => r.map(esc).join(',')).join('\n'); mime = 'text/csv'; ext = 'csv'
      }
      else { // txt
        content = ex.formatted_full || ex.apa_plain || result.sources.map((s, i) => `${i + 1}. ${s.citation}`).join('\n\n')
        mime = 'text/plain'; ext = 'txt'
      }
      if (!content) { setError('Нет данных для экспорта — сгенерируйте заново'); return }
      saveBlob(new Blob([content], { type: `${mime};charset=utf-8` }), ext)
    } catch (e) {
      setError('Не удалось сформировать файл')
    }
  }

  const copyAll = () => {
    if (!result?.sources) return
    const text = result.sources.map((s, i) => `${i + 1}. ${s.citation}`).join('\n\n')
    navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const renderSourceItem = (s, idx) => {
    if (!s) return null
    const rel = RELEVANCE_BADGE[s.relevance] || RELEVANCE_BADGE.aux
    return (
      <li key={idx} className="text-sm pb-3 border-b border-border/50 last:border-0">
        <div className="flex items-start gap-2">
          <span className="inline-block min-w-[1.5rem] text-muted-foreground tabular-nums">{idx + 1}.</span>
          <div className="flex-1 space-y-1">
            <div className="leading-relaxed">{s.citation}</div>

            {s.annotation && (
              <div className="text-xs text-muted-foreground italic">
                <Sparkles className="w-3 h-3 inline mr-1 opacity-60" />
                {s.annotation}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {s.status && STATUS_BADGE[s.status] && (
                <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', STATUS_BADGE[s.status].color)}
                      title={s.status_label || STATUS_BADGE[s.status].label}>
                  {STATUS_BADGE[s.status].label}
                </span>
              )}
              <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', rel.color)}>
                {rel.label}
              </span>
              {s.jurisdiction && s.jurisdiction !== 'world' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                  {JURISDICTION_LABEL[s.jurisdiction] || s.jurisdiction}
                </span>
              )}
              {s.thematic_block && groupMode !== 'thematic' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
                  {s.thematic_block}
                </span>
              )}
              {s.verification?.is_verified && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700"
                      title="Источник верифицирован — есть DOI / ISBN / ID в базе">
                  ✓ verified
                </span>
              )}
              {s.doi && (
                <a href={`https://doi.org/${s.doi}`} target="_blank" rel="noreferrer"
                   className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5">
                  <ExternalLink className="w-3 h-3" /> DOI
                </a>
              )}
              {s.url && !s.doi && (
                <a href={s.url} target="_blank" rel="noreferrer"
                   className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5">
                  <ExternalLink className="w-3 h-3" /> URL
                </a>
              )}
              {s.year && <span className="text-[10px] text-muted-foreground">{s.year}</span>}
              {s.language && (
                <span className="text-[10px] text-muted-foreground inline-flex items-center gap-0.5">
                  <Languages className="w-3 h-3" /> {String(s.language).toUpperCase().slice(0,2)}
                </span>
              )}
            </div>

            {Array.isArray(s.warnings) && s.warnings.length > 0 && (
              <div className="text-xs text-amber-600 mt-1 flex items-start gap-1">
                <AlertTriangle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                <span>{s.warnings.map(w => w.message || w).join(' · ')}</span>
              </div>
            )}
          </div>
        </div>
      </li>
    )
  }

  const renderGroupedSources = () => {
    if (!result?.sources?.length) return null

    if (groupMode === 'flat') {
      return (
        <ol className="space-y-3 ml-4">
          {result.sources.map((s, i) => renderSourceItem(s, i))}
        </ol>
      )
    }

    const groups = groupMode === 'thematic'
      ? Object.entries(result.by_thematic_block || {})
      : Object.entries(result.by_cluster || {})

    return groups.map(([groupName, items]) => (
      <div key={groupName} className="mb-6">
        <h3 className={cn(
          'text-sm font-semibold inline-block px-2.5 py-1 rounded border mb-3',
          CLUSTER_COLORS[groupName] || 'bg-muted/40 border-border'
        )}>
          {groupName} <span className="opacity-70">({items.length})</span>
        </h3>
        <ol className="space-y-3 ml-4">
          {items.map(({ index }) => renderSourceItem(result.sources[index], index))}
        </ol>
      </div>
    ))
  }

  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <Lightbulb className="w-4 h-4" />
          Подбор литературы по теме
        </div>
        <h1 className="text-3xl font-bold">Экспорт библиографии</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">
          Заполните форму — система проанализирует тему, разобьёт её на смысловые направления
          и подберёт релевантные источники из научной базы CiteX, зарубежных публикаций
          (PubMed, OpenAlex), судебной практики Узбекистана и нормативных актов.
        </p>
      </div>

      <div className="space-y-4 bg-card border rounded-xl p-5">
        <div>
          <label className="block text-sm font-medium mb-1">
            Тема исследования <span className="text-red-500">*</span>
          </label>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Например: Применение искусственного интеллекта в выявлении академического плагиата"
            rows={2}
            className="w-full p-3 border rounded-md bg-background"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Тип работы</label>
            <select value={workType}
              onChange={(e) => {
                const wt = e.target.value
                setWorkType(wt)
                const found = WORK_TYPES.find(w => w.v === wt)
                if (found) setCount(found.count)
              }}
              className="w-full p-2 border rounded-md bg-background">
              {WORK_TYPES.map(w => <option key={w.v} value={w.v}>{w.label} (~{w.count})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Кол-во источников</label>
            <input type="number" min="5" max="200" value={count}
              onChange={(e) => setCount(e.target.value)}
              className="w-full p-2 border rounded-md bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Стиль оформления</label>
            <select value={citationStyle} onChange={(e) => setCitationStyle(e.target.value)}
              className="w-full p-2 border rounded-md bg-background">
              {STYLES.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
            </select>
          </div>
        </div>

        <button onClick={() => setShowAdvanced(s => !s)}
          className="flex items-center gap-1 text-sm text-primary hover:underline">
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          {showAdvanced ? 'Скрыть' : 'Расширенные параметры'}
        </button>

        {showAdvanced && (
          <div className="space-y-4 p-4 bg-muted/30 rounded-md">
            <div>
              <label className="block text-sm font-medium mb-1">Исследовательский вопрос</label>
              <textarea
                value={researchQuestion} onChange={(e) => setResearchQ(e.target.value)}
                placeholder="Например: Как методы семантического анализа повышают точность выявления плагиата?"
                rows={2} className="w-full p-2 border rounded-md bg-background"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Аспекты темы (3-7)</label>
              <div className="flex gap-2">
                <input value={aspectInput}
                  onChange={(e) => setAspectInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addItem(aspectInput, aspects, setAspects, setAspectInput))}
                  placeholder="теория, методология, эмпирика, технологии..."
                  className="flex-1 p-2 border rounded-md bg-background" />
                <button onClick={() => addItem(aspectInput, aspects, setAspects, setAspectInput)}
                  className="px-3 py-2 border rounded-md hover:bg-muted">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {aspects.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {aspects.map(a => (
                    <span key={a} className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                      {a}
                      <button onClick={() => removeItem(a, aspects, setAspects)}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Ключевые слова (10-20)</label>
              <div className="flex gap-2">
                <input value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addItem(keywordInput, keywords, setKeywords, setKeywordInput))}
                  placeholder="BERT, semantic similarity, plagiarism detection..."
                  className="flex-1 p-2 border rounded-md bg-background" />
                <button onClick={() => addItem(keywordInput, keywords, setKeywords, setKeywordInput)}
                  className="px-3 py-2 border rounded-md hover:bg-muted">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {keywords.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {keywords.map(k => (
                    <span key={k} className="inline-flex items-center gap-1 px-2 py-1 bg-blue-500/10 text-blue-700 rounded text-sm">
                      {k}
                      <button onClick={() => removeItem(k, keywords, setKeywords)}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Область знаний</label>
                <select value={domain} onChange={(e) => setDomain(e.target.value)}
                  className="w-full p-2 border rounded-md bg-background">
                  <option value="">— любая —</option>
                  {DOMAINS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Географический фокус</label>
                <select value={geoFocus} onChange={(e) => setGeoFocus(e.target.value)}
                  className="w-full p-2 border rounded-md bg-background">
                  {GEO_FOCUS.map(g => <option key={g.v} value={g.v}>{g.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Период публикаций</label>
                <select value={period} onChange={(e) => setPeriod(e.target.value)}
                  className="w-full p-2 border rounded-md bg-background">
                  {PERIODS.map(p => <option key={p.v} value={p.v}>{p.label}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Языки источников (пусто = все)</label>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map(lang => {
                  const active = languages.includes(lang.v)
                  return (
                    <button key={lang.v} onClick={() => toggleLanguage(lang.v)}
                      className={cn(
                        'inline-flex items-center gap-1 px-3 py-1 border rounded-full text-sm',
                        active ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                      )}>
                      <Languages className="w-3 h-3" /> {lang.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Типы источников (пусто = все)</label>
              <div className="flex flex-wrap gap-2">
                {SOURCE_TYPES.map(st => {
                  const Icon = st.icon
                  const active = sourceTypes.includes(st.v)
                  return (
                    <button key={st.v}
                      onClick={() => setSourceTypes(active
                        ? sourceTypes.filter(x => x !== st.v)
                        : [...sourceTypes, st.v])}
                      className={cn(
                        'inline-flex items-center gap-1 px-3 py-1 border rounded-full text-sm',
                        active ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                      )}>
                      <Icon className="w-3.5 h-3.5" />
                      {st.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includePatents}
                onChange={(e) => setIncludePatents(e.target.checked)}
                className="w-4 h-4" />
              <span className="text-sm">Включить патенты как отдельный раздел</span>
            </label>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button onClick={submit} disabled={loading || !topic.trim()}
            className="flex-1 md:flex-initial px-6 py-3 bg-primary text-primary-foreground rounded-md font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Подбираю литературу...' : 'Сформировать список'}
          </button>
        </div>

        {error && <div className="p-3 bg-red-500/10 text-red-700 rounded-md text-sm">{error}</div>}
      </div>

      {result && (
        <div className="mt-8">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <h2 className="text-xl font-bold">Найдено {result.total} источников</h2>
              <p className="text-sm text-muted-foreground">
                {result.queries_used?.length || 0} sub-запросов
                · {result.took_ms ?? '?'} мс
                · стиль: {STYLES.find(s => s.v === result.citation_style)?.label || result.citation_style}
                {result.stats && (
                  <> · верифицировано: <strong>{result.stats.verified}</strong>/{result.total}</>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button onClick={copyAll}
                className="px-3 py-1.5 border rounded-md hover:bg-muted text-sm inline-flex items-center gap-1">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Скопировано' : 'Скопировать APA'}
              </button>

              {/* Явный выбор формата скачивания: BIB или TXT */}
              <span className="text-xs text-muted-foreground ml-1 hidden sm:inline">Скачать:</span>
              <button onClick={() => downloadFormat('bibtex')}
                title="BibTeX (.bib) — для LaTeX, Zotero, Mendeley"
                className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-sm font-medium inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> Скачать BIB
              </button>
              <button onClick={() => downloadFormat('txt')}
                title="Простой текст (.txt) — готовый список литературы"
                className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-sm font-medium inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> Скачать TXT
              </button>

              {/* Прочие форматы */}
              <button onClick={() => downloadFormat('ris')}
                className="px-3 py-1.5 border rounded-md hover:bg-muted text-sm inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> .ris
              </button>
              <button onClick={() => downloadFormat('docx')}
                className="px-3 py-1.5 border rounded-md hover:bg-muted text-sm inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> Word
              </button>
              <button onClick={() => downloadFormat('xlsx')}
                className="px-3 py-1.5 border rounded-md hover:bg-muted text-sm inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> .csv
              </button>
              <button onClick={() => downloadFormat('json')}
                className="px-3 py-1.5 border rounded-md hover:bg-muted text-sm inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> .json
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 mb-4 text-xs">
            <span className="text-muted-foreground mr-1">Группировка:</span>
            {[
              { v: 'thematic', label: 'По темам' },
              { v: 'type',     label: 'По типу' },
              { v: 'flat',     label: 'Без группировки' },
            ].map(opt => (
              <button key={opt.v}
                onClick={() => setGroupMode(opt.v)}
                className={cn(
                  'px-2 py-0.5 rounded border text-xs',
                  groupMode === opt.v ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
                )}>
                {opt.label}
              </button>
            ))}
          </div>

          {result.quality && (() => {
            const q = result.quality
            const rd = READINESS_LABEL[q.readiness] || READINESS_LABEL.medium
            return (
              <div className={cn('rounded-lg border p-3 mb-4', rd.col)}>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <div className="font-semibold text-sm">Качество результата: {rd.txt}</div>
                  <div className="text-xs">
                    <strong>{q.found}</strong> / {q.requested} источников
                    ({Math.round((q.completion_ratio || 0) * 100)}%)
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-1 text-xs">
                  <div>с годом: <strong>{q.with_year}</strong> · без года: <strong>{q.without_year}</strong></div>
                  <div>с авторами: <strong>{q.with_authors}</strong></div>
                  <div>с DOI: <strong>{q.with_doi}</strong></div>
                  <div>
                    рел.: 🟢{q.by_relevance?.high || 0}
                    · 🟡{q.by_relevance?.medium || 0}
                    · ⚪{q.by_relevance?.low || 0}
                  </div>
                  <div className="col-span-2 md:col-span-4 mt-1 pt-1 border-t border-current/20">
                    статус: ✅готов {q.by_status?.ready || 0}
                    {(q.by_status?.needs_review || 0) > 0 && <> · ⚠️требует проверки {q.by_status.needs_review}</>}
                    {(q.by_status?.weak_relevance || 0) > 0 && <> · 🔻слабая релевантность {q.by_status.weak_relevance}</>}
                    {(q.by_status?.incomplete || 0) > 0 && <> · ❌неполных {q.by_status.incomplete}</>}
                  </div>
                </div>
              </div>
            )
          })()}

          {result.by_jurisdiction && Object.keys(result.by_jurisdiction).length > 1 && (
            <div className="text-xs text-muted-foreground bg-muted/30 border border-border rounded p-2 mb-4">
              <strong>Карта по юрисдикциям:</strong>{' '}
              {Object.entries(result.by_jurisdiction)
                .sort((a,b) => b[1]-a[1])
                .map(([j, n]) => (
                  <span key={j} className="mr-2 inline-block">
                    {JURISDICTION_LABEL[j] || j}: <strong>{n}</strong>
                  </span>
                ))}
            </div>
          )}

          {Array.isArray(result.coverage_warnings) && result.coverage_warnings.length > 0 && (
            <div className="text-xs bg-amber-50 border border-amber-200 rounded p-2 mb-4 space-y-1">
              {result.coverage_warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5 text-amber-800">
                  <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                  <span>{w.message}</span>
                </div>
              ))}
            </div>
          )}

          {result.stats?.warnings_by_code && Object.keys(result.stats.warnings_by_code).length > 0 && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-4">
              <strong>Предупреждения по корпусу:</strong>{' '}
              {Object.entries(result.stats.warnings_by_code).map(([code, n]) => (
                <span key={code} className="mr-2">{code}: {n}</span>
              ))}
            </div>
          )}

          {renderGroupedSources()}

          {Array.isArray(result.rejected_candidates) && result.rejected_candidates.length > 0 && (
            <details className="mt-6 text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                Отброшенные кандидаты ({result.rejected_candidates.length})
              </summary>
              <ul className="mt-2 space-y-1 pl-4 border-l border-border">
                {result.rejected_candidates.slice(0, 20).map((r, i) => (
                  <li key={i} className="text-muted-foreground">
                    <span className="font-medium text-foreground">[{r.reason}]</span>{' '}
                    {r.title || r.count + ' шт.'}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}
