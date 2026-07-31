import { useState, useRef, useCallback } from 'react'
import { Upload, FileText, Loader2, AlertCircle, CheckCircle, Search, ExternalLink, X, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const VERDICT_STYLES = {
  high:   { color: 'text-red-700',    bg: 'bg-red-50',    border: 'border-red-200',    label: 'Высокая схожесть' },
  medium: { color: 'text-amber-700',  bg: 'bg-amber-50',  border: 'border-amber-200',  label: 'Средняя схожесть' },
  low:    { color: 'text-emerald-700',bg: 'bg-emerald-50',border: 'border-emerald-200',label: 'Низкая схожесть' },
}

const MODE_INFO = {
  strict:   { label: 'Строгий',        cos: '0.82', desc: 'Больше совпадений, меньше пропусков. Для редакторских проверок.' },
  balanced: { label: 'Сбалансированный', cos: '0.88', desc: 'По умолчанию — оптимальный баланс точности и полноты.' },
  lenient:  { label: 'Мягкий',         cos: '0.94', desc: 'Только почти идентичный текст. Для поиска прямых копий.' },
}

export default function PlagiarismPage() {
  const [file, setFile] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [mode, setMode] = useState('balanced')
  const [showAllChunks, setShowAllChunks] = useState(false)
  const inputRef = useRef(null)

  const handleFile = useCallback((f) => {
    setError(null); setResult(null)
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.pdf')) {
      setError('Только PDF файлы'); return
    }
    if (f.size > 50 * 1024 * 1024) {
      setError('PDF слишком большой (max 50 MB)'); return
    }
    setFile(f)
  }, [])

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false)
    handleFile(e.dataTransfer.files?.[0])
  }

  const onDragOver = (e) => { e.preventDefault(); setDragOver(true) }
  const onDragLeave = () => setDragOver(false)

  const submit = async () => {
    if (!file) return
    setLoading(true); setError(null); setResult(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post(
        `/rag/plagiarism-check?mode=${mode}`,
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }
      )
      setResult(res.data)
    } catch (e) {
      const msg = e.response?.data?.message || e.message || 'Ошибка проверки'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const reset = () => { setFile(null); setResult(null); setError(null); inputRef.current && (inputRef.current.value = '') }

  const downloadReport = async () => {
    if (!result) return
    try {
      const res = await api.post('/rag/plagiarism-report', result, { responseType: 'blob', timeout: 60000 })
      const blob = new Blob([res.data], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `plagiarism-${(result.filename || 'report').replace(/\.pdf$/i, '')}.pdf`
      document.body.appendChild(a); a.click()
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 0)
    } catch (e) {
      setError(e.response?.data?.message || 'Не удалось сгенерировать PDF')
    }
  }

  const [appealSending, setAppealSending] = useState(false)
  const [appealSent, setAppealSent] = useState(false)
  const submitAppeal = async () => {
    if (!result) return
    setAppealSending(true)
    try {
      const body = `Оспариваю результат проверки заимствований.

Файл: ${result.filename}
SHA256: ${result.file_sha256}
Режим: ${result.summary.mode} (порог ${result.summary.threshold})
Вердикт: ${result.summary.verdict}
Общее заимствование: ${result.metrics?.total_overlap ?? result.summary.similarity_pct}%
Max single source: ${result.metrics?.max_single_source ?? '—'}%
Формула: ${result.formula_version || 'v2.0'}
Корпус: ${result.corpus_version || '—'}

Обоснование (заполните):
—

Прошу пересмотреть результат вручную.`
      await api.post('/tickets', {
        subject: `Оспаривание результата проверки (${result.file_sha256?.slice(0, 12)})`,
        message: body,
        category: 'similarity_appeal',
      })
      setAppealSent(true)
    } catch (e) {
      setError(e.response?.data?.message || 'Не удалось отправить обжалование')
    } finally {
      setAppealSending(false)
    }
  }

  const verdict = result?.summary?.verdict || 'low'
  const vstyle = VERDICT_STYLES[verdict]

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
          <Search className="w-8 h-8 text-primary" />
          Проверка заимствований
        </h1>
        <p className="text-muted-foreground">
          Загрузите PDF — мы сравним содержимое с корпусом CiteX (5+ млн научных публикаций) и покажем найденные совпадения. Результат — это <b>индикатор схожести</b>, а не юридическое заключение о плагиате.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Список литературы, цитаты в кавычках и типовые формулировки автоматически исключаются перед анализом.
          {' '}<Link to="/similarity-policy" className="text-primary hover:underline">Подробнее о методологии →</Link>
        </p>
      </div>

      {!result && (
        <div
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          className={cn(
            'border-2 border-dashed rounded-xl p-12 text-center transition-colors',
            dragOver ? 'border-primary bg-primary/5' : 'border-border bg-card',
            file && 'border-emerald-400 bg-emerald-50/40'
          )}
        >
          {!file ? (
            <>
              <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-lg font-medium mb-2">Перетащите PDF сюда</p>
              <p className="text-sm text-muted-foreground mb-4">или</p>
              <button
                onClick={() => inputRef.current?.click()}
                className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90"
              >
                Выбрать файл
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <p className="text-xs text-muted-foreground mt-4">PDF, до 50 МБ</p>
            </>
          ) : (
            <div>
              <FileText className="w-10 h-10 mx-auto mb-3 text-emerald-600" />
              <p className="font-medium mb-1">{file.name}</p>
              <p className="text-sm text-muted-foreground mb-5">
                {(file.size / 1024 / 1024).toFixed(2)} МБ
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={submit}
                  disabled={loading}
                  className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Проверяем...</> : 'Проверить'}
                </button>
                <button
                  onClick={reset}
                  disabled={loading}
                  className="px-4 py-2.5 rounded-lg border border-border hover:bg-muted"
                >
                  Сбросить
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {!result && (
        <div className="mt-6">
          <p className="text-sm text-muted-foreground mb-2">Режим проверки</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {Object.entries(MODE_INFO).map(([key, info]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                disabled={loading}
                className={cn(
                  'text-left rounded-lg border p-3 transition-colors',
                  mode === key
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card hover:border-primary/40',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{info.label}</span>
                  <span className="text-xs font-mono text-muted-foreground">cos≥{info.cos}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-snug">{info.desc}</p>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Режим влияет только на порог срабатывания по векторной близости. Финальный score и вердикт рассчитываются по зафиксированной формуле v2 (см. отчёт PDF).
          </p>
        </div>
      )}

      {error && (
        <div className="mt-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Ошибка</p>
            <p className="text-sm">{error}</p>
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* Summary card */}
          <div className={cn('rounded-xl border p-6', vstyle.bg, vstyle.border)}>
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Файл</p>
                <p className="font-medium">{result.filename}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={downloadReport}
                  className="px-3 py-1.5 rounded-lg bg-white/70 hover:bg-white text-sm font-medium inline-flex items-center gap-1.5 border border-white/40"
                  title="Скачать отчёт PDF"
                >
                  <Download className="w-4 h-4" /> PDF отчёт
                </button>
                {!appealSent ? (
                  <button
                    onClick={submitAppeal}
                    disabled={appealSending}
                    className="px-3 py-1.5 rounded-lg bg-white/70 hover:bg-white text-sm font-medium inline-flex items-center gap-1.5 border border-white/40 disabled:opacity-50"
                    title="Оспорить результат — отправит тикет администратору"
                  >
                    {appealSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertCircle className="w-4 h-4" />}
                    Оспорить
                  </button>
                ) : (
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-sm font-medium inline-flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" /> Отправлено
                  </span>
                )}
                <button onClick={reset} className="p-2 rounded-lg hover:bg-white/50" aria-label="Закрыть">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {/* Primary metric — token-based overlap */}
            <div className="mb-4">
              <div className="flex items-baseline gap-2">
                <span className={cn('text-4xl font-bold font-mono', vstyle.color)}>
                  {(result.metrics?.total_overlap ?? result.summary.similarity_pct).toFixed(1)}%
                </span>
                <span className="text-sm text-muted-foreground">общее заимствование</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Формула: доля уникальных токенов документа, попавших в совпадения с корпусом
                · v{result.formula_version || '2.0'}
              </p>
            </div>

            {/* Detailed metrics */}
            {result.metrics && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
                  <Stat
                    label="Совпадающие фразы"
                    value={`${result.metrics.max_phrase_overlap ?? 0}%`}
                    tooltip="Самое большое совпадение последовательностей из 7 слов подряд (реальная копи-паст)"
                    accent
                  />
                  <Stat
                    label="Один источник max"
                    value={`${result.metrics.max_single_source}%`}
                    tooltip="Максимальная доля совпадения с одним конкретным источником"
                  />
                  <Stat
                    label="Плотность фраз"
                    value={`${result.metrics.phrase_density ?? 0}%`}
                    tooltip="% фрагментов где есть значимый phrase-level повтор"
                  />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                  <Stat label="Без цитат" value={`${result.metrics.uncited_overlap}%`} tooltip="Заимствование за вычетом оформленных цитат" />
                  <Stat label="Self-overlap" value={`${result.metrics.self_overlap}%`} tooltip="Совпадение с собственными работами автора (не является нарушением)" />
                  <Stat label="Без boilerplate" value={`${result.metrics.boilerplate_adjusted}%`} tooltip="За вычетом типовых научных формулировок" />
                  <Stat label="Total token overlap" value={`${result.metrics.total_overlap}%`} tooltip="Общее пересечение уникальных слов (без учёта порядка)" />
                </div>
              </>
            )}

            <div className={cn('inline-block px-3 py-1.5 rounded-full text-sm font-medium', vstyle.color, 'bg-white/60')}>
              {verdict === 'high' ? '⚠️ ' : verdict === 'medium' ? '⚡ ' : '✅ '}
              {result.verdict_rules?.[verdict]?.label_ru || vstyle.label}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              {result.summary.matched_chunks}/{result.summary.total_chunks} фрагментов
              · режим «{MODE_INFO[result.summary.mode]?.label || 'Сбалансированный'}» (cos≥{result.summary.threshold})
              · обработано за {((result.timings_ms?.total || 0) / 1000).toFixed(1)} сек
              {result.cache_hit && ' · из кеша'}
            </p>
            {result.cleaning && (
              <p className="text-xs text-muted-foreground mt-1">
                Очищено: {result.cleaning.reduction_pct}% текста
                ({result.cleaning.quotes_stripped} цитат
                {result.cleaning.bibliography_stripped ? ', библиография удалена' : ''})
              </p>
            )}
          </div>

          {/* Top matched phrases — реальные совпадающие фразы 7+ слов */}
          {result.top_matched_phrases?.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold mb-2">
                Совпадающие фразы ({result.top_matched_phrases.length})
              </h2>
              <p className="text-xs text-muted-foreground mb-3">
                Это последовательности из 7+ слов подряд найденные в корпусе.
                Это реальный признак копирования — в отличие от scattered keyword overlap.
              </p>
              <div className="space-y-2">
                {result.top_matched_phrases.map((p, i) => (
                  <div key={i} className="p-3 rounded-lg border border-amber-200 bg-amber-50">
                    <div className="font-mono text-sm leading-relaxed text-foreground">
                      «{p.phrase}»
                    </div>
                    {p.source_title && (
                      <div className="text-xs text-muted-foreground mt-1.5 truncate">
                        ▸ из: <span className="text-foreground">{p.source_title}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sources */}
          {result.sources?.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold mb-3">Источники ({result.sources.length})</h2>
              <div className="space-y-3">
                {result.sources.map((s, i) => (
                  <div key={i} className="p-4 rounded-lg border border-border bg-card hover:shadow-sm transition-shadow">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium leading-snug">{s.title || 'Без названия'}</p>
                        {s.authors && <p className="text-sm text-muted-foreground mt-0.5 truncate">{s.authors}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-mono font-semibold">{(s.max_score * 100).toFixed(1)}%</div>
                        <div className="text-xs text-muted-foreground">{s.matched_chunks} совп.</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="px-2 py-0.5 rounded bg-muted">{s.collection === 'inlibrary_articles' ? 'CiteX' : 'Scholarly'}</span>
                      {s.publication_year && (
                        <span className="px-2 py-0.5 rounded bg-muted">{s.publication_year}</span>
                      )}
                      {/* Multi-ID — no longer DOI-only */}
                      {s.identifiers?.doi && (
                        <a href={`https://doi.org/${s.identifiers.doi}`} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline">
                          DOI <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {s.identifiers?.arxiv_id && (
                        <a href={`https://arxiv.org/abs/${s.identifiers.arxiv_id}`} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline">
                          arXiv <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {s.identifiers?.pmid && (
                        <a href={`https://pubmed.ncbi.nlm.nih.gov/${s.identifiers.pmid}`} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline">
                          PMID <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {s.identifiers?.openalex_id && !s.identifiers?.doi && (
                        <a href={`https://openalex.org/${s.identifiers.openalex_id}`} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline">
                          OpenAlex <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {s.collection === 'inlibrary_articles' && s.source_id && (
                        <Link to={`/articles/${s.source_id}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                          Карточка <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                      <span className="ml-auto">avg {(s.avg_score * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chunk details (collapsible) */}
          {result.chunks?.length > 0 && (
            <div>
              <button
                onClick={() => setShowAllChunks(!showAllChunks)}
                className="text-sm text-primary hover:underline mb-3"
              >
                {showAllChunks ? 'Скрыть' : 'Показать'} разбивку по фрагментам ({result.chunks.length})
              </button>
              {showAllChunks && (
                <div className="space-y-3 max-h-[700px] overflow-y-auto pr-2">
                  {result.chunks.map((c) => (
                    <ChunkCompare key={c.chunk_index} chunk={c} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, highlight, tooltip, accent }) {
  return (
    <div title={tooltip} className={accent ? 'p-3 rounded-lg bg-amber-50 border border-amber-200' : ''}>
      <p className={cn('text-xs uppercase tracking-wide cursor-help', accent ? 'text-amber-900' : 'text-muted-foreground')}>{label}</p>
      <p className={cn('text-xl font-bold font-mono mt-0.5', highlight, accent && 'text-amber-900')}>{value}</p>
    </div>
  )
}

// Tokenize for diff: split on whitespace, keep word→position info
function tokenize(s) {
  if (!s) return []
  return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
}

// Compute set of overlapping tokens (1-grams + 2-grams) — naive plagiat-style highlight
function commonTokens(a, b) {
  const sa = new Set(tokenize(a))
  const sb = new Set(tokenize(b))
  const common = new Set()
  for (const t of sa) if (sb.has(t) && t.length >= 4) common.add(t)
  return common
}

// Render text with matched tokens highlighted yellow
function HighlightedText({ text, common }) {
  if (!text) return null
  if (!common || common.size === 0) return <span>{text}</span>
  // split keeping separators
  const parts = text.split(/(\s+|[.,;:!?()[\]{}"'-])/)
  return (
    <>
      {parts.map((p, i) => {
        const lc = p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
        const isHl = lc.length >= 4 && common.has(lc)
        return isHl
          ? <mark key={i} className="bg-amber-200/80 text-amber-900 rounded px-0.5">{p}</mark>
          : <span key={i}>{p}</span>
      })}
    </>
  )
}

function ChunkCompare({ chunk }) {
  const matched = chunk.is_matched && chunk.top_match
  const common = matched ? commonTokens(chunk.chunk_text, chunk.top_match.matched_text) : new Set()

  return (
    <div className={cn(
      'rounded-lg border overflow-hidden',
      matched ? 'border-amber-200' : 'border-border'
    )}>
      <div className={cn(
        'flex items-center justify-between px-3 py-2 text-xs gap-2',
        matched ? 'bg-amber-50' : 'bg-muted/40'
      )}>
        <span className="font-mono text-muted-foreground truncate">
          #{chunk.chunk_index}
          {chunk.section_heading && <span className="ml-1 italic">· {chunk.section_heading}</span>}
          <span className="ml-1">· {chunk.chunk_word_count}w</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {matched && chunk.match_type && (
            <span className={cn(
              'px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide',
              chunk.match_type === 'exact' && 'bg-red-100 text-red-700',
              chunk.match_type === 'partial' && 'bg-amber-100 text-amber-700',
              chunk.match_type === 'semantic' && 'bg-blue-100 text-blue-700',
            )}
              title={
                chunk.match_type === 'exact' ? 'Текстовое совпадение (>60% общих токенов)' :
                chunk.match_type === 'partial' ? 'Частичный парафраз (30-60% токенов)' :
                'Семантическая близость (разные слова, близкий смысл)'
              }>
              {chunk.match_type === 'exact' ? 'точное' : chunk.match_type === 'partial' ? 'частичное' : 'семант.'}
            </span>
          )}
          {chunk.top_match && (
            <span className="font-mono">
              {(chunk.top_match.score * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
      <div className={cn('grid', matched ? 'md:grid-cols-2 divide-x divide-amber-100' : 'grid-cols-1')}>
        <div className="p-3 text-sm">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">Ваш текст</div>
          <p className="leading-relaxed">
            <HighlightedText text={chunk.chunk_text} common={common} />
          </p>
        </div>
        {matched && (
          <div className="p-3 text-sm bg-amber-50/30">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center justify-between">
              <span>Совпадение в источнике</span>
              <span className="text-amber-800 truncate ml-2 normal-case max-w-[200px]" title={chunk.top_match.title}>
                ↳ {chunk.top_match.title}
              </span>
            </div>
            <p className="leading-relaxed">
              <HighlightedText text={chunk.top_match.matched_text} common={common} />
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
