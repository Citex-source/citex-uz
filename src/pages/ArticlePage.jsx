import { useEffect, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ChevronLeft, Calendar, Eye, Download, BookOpen, User, ExternalLink, Loader, Quote, Copy, FileDown, Check } from 'lucide-react'

import { articlesApi } from '../lib/api'
import { formatNumber } from '../lib/utils'
import useDocumentMeta from '../utils/useDocumentMeta'
import { useI18n, pick } from '../i18n/index'
import { Breadcrumbs } from '../components/ui/Breadcrumbs'

// Three UX groups — ГОСТ 7.1-2003 (formal description) and ГОСТ Р 7.0.5-2008
// (bibliographic reference in a paper) are different standards for different
// use cases. Mixing them into one "ГОСТ" bucket, as before, produced wrong
// citations half the time. Export group is for ref managers; formats there
// are fundamentally file formats, not styles.
const CITE_GROUPS = [
  {
    id: 'reference',
    labelRu: 'Ссылка',
    labelUz: 'Havola',
    labelEn: 'Reference',
    tooltipRu: 'Библиографическая ссылка — для списка литературы в статье',
    formats: [
      { id: 'gost705', label: 'ГОСТ Р 7.0.5', hint: 'Библиографическая ссылка (в статье)' },
      { id: 'apa',     label: 'APA',          hint: 'APA 7th' },
      { id: 'mla',     label: 'MLA',          hint: 'MLA 9th' },
    ],
  },
  {
    id: 'description',
    labelRu: 'Описание',
    labelUz: 'Tavsif',
    labelEn: 'Description',
    tooltipRu: 'Библиографическое описание — для каталогов и карточек',
    formats: [
      { id: 'gost71', label: 'ГОСТ 7.1', hint: 'Библиографическое описание (каталожное)' },
    ],
  },
  {
    id: 'export',
    labelRu: 'Экспорт',
    labelUz: 'Eksport',
    labelEn: 'Export',
    tooltipRu: 'Для менеджеров ссылок (Zotero, Mendeley, EndNote)',
    formats: [
      { id: 'bibtex', label: 'BibTeX', hint: '.bib (LaTeX / Zotero)' },
      { id: 'ris',    label: 'RIS',    hint: '.ris (EndNote / Mendeley)' },
    ],
  },
]

function CiteBox({ articleId, isUz, lang }) {
  const [open, setOpen] = useState(false)
  const [activeGroup, setActiveGroup] = useState('reference')
  const [active, setActive] = useState('gost705')
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const fetchCite = async (fmt) => {
    setLoading(true); setCopied(false)
    try {
      const token = localStorage.getItem('token') || sessionStorage.getItem('token')
      const res = await fetch(`/api/articles/${articleId}/cite?format=${fmt}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Failed')
      const body = await res.text()
      setText(body)
      setActive(fmt)
    } catch (e) {
      setText(pick(lang, 'Ошибка загрузки', 'Xatolik', 'Loading error'))
    } finally { setLoading(false) }
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {}
  }

  const download = (fmt) => {
    window.open(`/api/articles/${articleId}/cite?format=${fmt}&download=1`, '_blank')
  }

  const catalogCard = () => {
    window.open(`/api/articles/${articleId}/catalog-card`, '_blank')
  }

  return (
    <div className="bg-card rounded-2xl p-5 border border-border">
      <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
        <Quote className="w-4 h-4" /> {pick(lang, 'Процитировать', 'Iqtibos olish', 'Cite')}
      </h3>
      {!open ? (
        <button
          onClick={() => { setOpen(true); fetchCite('gost705') }}
          className="w-full py-2.5 px-3 rounded-lg border border-border text-sm font-medium hover:bg-muted flex items-center justify-center gap-2"
        >
          <Quote className="w-4 h-4" /> {pick(lang, 'Показать форматы', 'Ko\'rsatish', 'Show formats')}
        </button>
      ) : (
        <>
          {/* Top-level group tabs — separates different ГОСТ standards */}
          <div className="flex gap-1 mb-2 border-b border-border">
            {CITE_GROUPS.map(g => (
              <button
                key={g.id}
                onClick={() => {
                  setActiveGroup(g.id)
                  const firstFmt = g.formats[0].id
                  fetchCite(firstFmt)
                }}
                title={g.tooltipRu}
                className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activeGroup === g.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {pick(lang, g.labelRu, g.labelUz, g.labelEn)}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mb-2 leading-snug">
            {CITE_GROUPS.find(g => g.id === activeGroup)?.tooltipRu}
          </p>
          {/* Format tabs within the active group */}
          <div className="flex flex-wrap gap-1 mb-3">
            {CITE_GROUPS.find(g => g.id === activeGroup)?.formats.map(f => (
              <button
                key={f.id}
                onClick={() => fetchCite(f.id)}
                title={f.hint}
                className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${active === f.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border hover:bg-muted'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <textarea
              value={loading ? '…' : text}
              readOnly
              rows={active === 'bibtex' || active === 'ris' ? 7 : 4}
              className="w-full px-3 py-2 rounded-lg border border-border text-xs font-mono bg-muted/30 resize-none"
            />
          </div>
          <div className="flex gap-2 mt-2">
            <button
              onClick={copy}
              disabled={!text || loading}
              className="flex-1 py-2 px-2 rounded-lg border border-border text-xs font-medium hover:bg-muted inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {copied ? <><Check className="w-3.5 h-3.5 text-emerald-600" /> {pick(lang, 'Скопировано', 'Nusxalandi', 'Copied')}</> : <><Copy className="w-3.5 h-3.5" /> {pick(lang, 'Копировать', 'Nusxa', 'Copy')}</>}
            </button>
            <button
              onClick={() => download(active)}
              disabled={!text || loading}
              className="flex-1 py-2 px-2 rounded-lg border border-border text-xs font-medium hover:bg-muted inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" /> {pick(lang, 'Файл', 'Fayl', 'File')}
            </button>
          </div>
          <button
            onClick={catalogCard}
            className="mt-2 w-full py-2 px-2 rounded-lg border border-border text-xs font-medium hover:bg-muted inline-flex items-center justify-center gap-1.5"
            title="ГОСТ 7.1-2003"
          >
            <FileDown className="w-3.5 h-3.5" /> {pick(lang, 'Каталожная карточка PDF', 'Katalog kartasi PDF', 'Catalog card PDF')}
          </button>
        </>
      )}
    </div>
  )
}

const categoryColors = {
  'Медицина': 'bg-rose-500/10 text-rose-500 border-rose-200',
  'IT': 'bg-blue-500/10 text-blue-500 border-blue-200',
  'Технологии': 'bg-blue-500/10 text-blue-500 border-blue-200',
  'Экономика': 'bg-amber-500/10 text-amber-500 border-amber-200',
  'Право': 'bg-amber-500/10 text-amber-500 border-amber-200',
  'Естественные науки': 'bg-green-500/10 text-green-500 border-green-200',
  'Гуманитарные науки': 'bg-purple-500/10 text-purple-500 border-purple-200',
}

export function ArticleDetailPage() {
  const { lang } = useI18n()
  const isUz = lang === 'uz'
  const { id } = useParams()
  const [article, setArticle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [currentArticleLang, setCurrentArticleLang] = useState(null)
  const [translations, setTranslations] = useState({})  // { ru: {title, abstract, model}, ... }
  const [translatingTo, setTranslatingTo] = useState(null)
  const [translateError, setTranslateError] = useState('')

  useEffect(() => {
    setLoading(true)
    articlesApi.get(id)
      .then(res => {
        setArticle(res.data)
        // Initial article language: prefer UI locale if доступен, иначе primary
        const detected = res.data?.languages_detected || []
        const uiLang = lang
        if (detected.includes(uiLang)) setCurrentArticleLang(uiLang)
        else if (res.data?.language_primary) setCurrentArticleLang(res.data.language_primary)
      })
      .catch(err => setError(err.response?.data?.message || pick(lang, 'Статья не найдена', 'Maqola topilmadi', 'Article not found')))
      .finally(() => setLoading(false))
  }, [id, lang])

  useDocumentMeta({
    title: article?.title || '',
    description: article?.abstract?.slice(0, 160) || '',
  })

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader className="w-8 h-8 text-primary animate-spin" />
      </div>
    )
  }

  if (error || !article) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground text-lg">{error || pick(lang, 'Статья не найдена', 'Maqola topilmadi', 'Article not found')}</p>
        <Link to="/" className="text-primary hover:underline">На главную</Link>
      </div>
    )
  }

  const authors = Array.isArray(article.authors) ? article.authors : []
  const keywords = Array.isArray(article.keywords) ? article.keywords : []
  const content = Array.isArray(article.content) ? article.content : []
  const sources = Array.isArray(article.sources) ? article.sources : []
  const catColor = categoryColors[article.categoryName] ?? 'bg-muted text-muted-foreground border-border'
  const journalName = article.journal?.name || article.journalName || ''
  const journalId = article.journal?.id || article.journalId
  const date = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
    : ''

  const metrics = article.metrics || {}
  const hasMetrics = metrics.citations > 0 || metrics.scopus > 0 || metrics.crossref > 0 || metrics.googleScholar > 0

  return (
    <div className="min-h-screen bg-background">
      {/* Header area */}
      <div className="bg-[#F5F5F5] relative overflow-hidden border-b border-border">
        <svg className="absolute right-0 top-0 w-[55%] h-full opacity-[0.06] pointer-events-none" viewBox="0 0 600 500" fill="none">
          <g stroke="#94a3b8" strokeWidth="0.8">
            <path d="M250,60 L300,30 L350,60 L350,120 L300,150 L250,120Z" />
            <path d="M300,30 L300,90 M350,60 L300,90 L250,60" />
            <path d="M350,60 L400,30 L450,60 L450,120 L400,150 L350,120Z" />
            <path d="M400,30 L400,90 M450,60 L400,90 L350,60" />
            <path d="M450,60 L500,30 L550,60 L550,120 L500,150 L450,120Z" />
            <path d="M500,30 L500,90 M550,60 L500,90 L450,60" />
            <path d="M300,150 L350,120 L400,150 L400,210 L350,240 L300,210Z" />
            <path d="M350,120 L350,180 M400,150 L350,180 L300,150" />
            <path d="M400,150 L450,120 L500,150 L500,210 L450,240 L400,210Z" />
            <path d="M450,120 L450,180 M500,150 L450,180 L400,150" />
            <path d="M350,240 L400,210 L450,240 L450,300 L400,330 L350,300Z" />
            <path d="M400,210 L400,270 M450,240 L400,270 L350,240" />
          </g>
        </svg>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          {/* Back link */}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors text-sm mb-6"
          >
            <ChevronLeft className="w-4 h-4" />
            {pick(lang, 'Назад', 'Orqaga', 'Back')}
          </Link>

          <Breadcrumbs items={[
            { label: pick(lang, 'Статьи', 'Maqolalar', 'Articles') },
            { label: article.title?.slice(0, 50) }
          ]} />

          {/* Category + Journal */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            {article.categoryName && (
              <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${catColor}`}>
                {article.categoryName}
              </span>
            )}
            {journalName && (
              <span className="flex items-center gap-1.5 text-muted-foreground text-sm">
                <BookOpen className="w-4 h-4" />
                {journalId ? (
                  <Link to={`/journals/${journalId}`} className="hover:text-primary transition-colors">
                    {journalName}
                  </Link>
                ) : journalName}
              </span>
            )}
          </div>

          {/* Title (multilingual если есть, с приоритетом LLM-перевода) */}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-snug mb-5">
            {translations[currentArticleLang]?.title
              || (article.title_by_lang && currentArticleLang && article.title_by_lang[currentArticleLang])
              || article.title}
          </h1>

          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
            {authors.length > 0 && (
              <span className="flex items-center gap-1.5 flex-wrap">
                <User className="w-4 h-4 shrink-0" />
                {authors.map((a, i) => {
                  const name = typeof a === 'string' ? a : a.name
                  const authorId = a.authorId
                  return (
                    <span key={i}>
                      {authorId ? (
                        <Link to={`/authors/${authorId}`} className="text-primary hover:underline">{name}</Link>
                      ) : (
                        <span>{name}</span>
                      )}
                      {i < authors.length - 1 && ',\u00A0'}
                    </span>
                  )
                })}
              </span>
            )}
            {date && (
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                {date}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Eye className="w-4 h-4" />
              {formatNumber(article.views || 0)} {pick(lang, 'просмотров', "ko'rishlar", 'views')}
            </span>
            <span className="flex items-center gap-1.5">
              <Download className="w-4 h-4" />
              {formatNumber(article.downloads || 0)} {pick(lang, 'скачиваний', 'yuklanmalar', 'downloads')}
            </span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left column — 2/3 */}
          <div className="lg:col-span-2 space-y-6">
            {/* Abstract — с tabs по языкам если multilingual + кнопка LLM-переведа */}
            {article.abstract && (
              <div className="bg-card rounded-2xl p-6 border border-border">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                  <h2 className="text-lg font-semibold text-foreground">{pick(lang, 'Аннотация', 'Annotatsiya', 'Abstract')}</h2>
                  <div className="flex gap-1 text-xs flex-wrap">
                    {['uz', 'ru', 'en'].map(l => {
                      const inDetected = (article.languages_detected || []).includes(l)
                      const inTrans = !!translations[l]
                      const available = inDetected || inTrans
                      const isActive = currentArticleLang === l
                      return (
                        <button key={l}
                          disabled={translatingTo === l}
                          onClick={async () => {
                            if (available) {
                              setCurrentArticleLang(l)
                              return
                            }
                            // Translate via LLM
                            try {
                              setTranslatingTo(l)
                              setTranslateError('')
                              const r = await articlesApi.translate(article.id, l)
                              setTranslations(prev => ({ ...prev, [l]: r.data }))
                              setCurrentArticleLang(l)
                            } catch (e) {
                              setTranslateError(e?.response?.data?.message || 'Не удалось перевести')
                            } finally {
                              setTranslatingTo(null)
                            }
                          }}
                          className={
                            'px-2.5 py-1 rounded border inline-flex items-center gap-1 ' +
                            (isActive
                              ? 'bg-primary text-primary-foreground border-primary'
                              : available ? 'hover:bg-muted' : 'border-dashed text-muted-foreground hover:bg-muted')
                          }>
                          {translatingTo === l && <span className="animate-spin">⟳</span>}
                          {l === 'uz' ? "O'zbekcha" : l === 'ru' ? 'Русский' : 'English'}
                          {!available && translatingTo !== l && <span className="text-[10px] opacity-70">+ перевести</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                  {(translations[currentArticleLang]?.abstract)
                    || (article.abstract_by_lang && currentArticleLang && article.abstract_by_lang[currentArticleLang])
                    || article.abstract}
                </p>
                {translations[currentArticleLang] && !article.languages_detected?.includes(currentArticleLang) && (
                  <div className="text-xs text-amber-700 mt-2 italic">
                    🤖 Машинный перевод (модель {translations[currentArticleLang].model || 'AI'})
                  </div>
                )}
                {translateError && (
                  <div className="text-xs text-red-600 mt-2">{translateError}</div>
                )}
                {article.languages_detected && article.languages_detected.length > 1 && (
                  <div className="text-xs text-muted-foreground/70 mt-3 italic">
                    Доступны: {article.languages_detected.map(l => l.toUpperCase()).join(', ')} · основной: {(article.language_primary || 'uz').toUpperCase()}
                  </div>
                )}
              </div>
            )}

            {/* Embedded PDF viewer */}
            {article.pdfUrl && (
              <div className="bg-card rounded-2xl p-4 border border-border">
                <h2 className="text-lg font-semibold text-foreground mb-3">PDF документ</h2>
                <iframe
                  src={article.pdfUrl?.startsWith('http') ? `/api/articles/${article.id}/pdf-proxy` : article.pdfUrl}
                  className="w-full rounded-xl border border-border"
                  style={{ height: '80vh', minHeight: '500px' }}
                  title="PDF Preview"
                />
              </div>
            )}

            {/* Content sections (hide pdf_extracted — used only for RAG) */}
            {content.filter(s => s.heading !== 'pdf_extracted').length > 0 && content.filter(s => s.heading !== 'pdf_extracted').map((section, i) => (
              <div key={i} className="bg-card rounded-2xl p-6 border border-border">
                {section.heading && (
                  <h2 className="text-lg font-semibold text-foreground mb-3">{section.heading}</h2>
                )}
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">{section.text}</p>
              </div>
            ))}

            {/* Keywords */}
            {keywords.length > 0 && (
              <div className="bg-card rounded-2xl p-6 border border-border">
                <h2 className="text-lg font-semibold text-foreground mb-3">{pick(lang, 'Ключевые слова', "Kalit so'zlar", 'Keywords')}</h2>
                <div className="flex flex-wrap gap-2">
                  {keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="text-sm px-3 py-1 rounded-full bg-muted text-muted-foreground border border-border"
                    >
                      {typeof kw === 'string' ? kw : kw.keyword || kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Sources */}
            {sources.length > 0 && (
              <div className="bg-card rounded-2xl p-6 border border-border">
                <h2 className="text-lg font-semibold text-foreground mb-3">{pick(lang, 'Источники', 'Manbalar', 'Sources')}</h2>
                <ol className="space-y-2 list-decimal list-inside text-muted-foreground text-sm">
                  {sources.map((s, i) => {
                    const safeUrl = s.url && /^https?:\/\//i.test(s.url) ? s.url : null
                    return (
                    <li key={i}>
                      {s.name}
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline ml-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </li>
                    )
                  })}
                </ol>
              </div>
            )}
          </div>

          {/* Right column — sidebar 1/3 */}
          <div className="space-y-5">
            {/* PDF buttons */}
            {article.pdfUrl && (
              <div className="bg-card rounded-2xl p-5 border border-border space-y-3">
                <a
                  href={article.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
                >
                  <BookOpen className="w-4 h-4" /> {pick(lang, 'Читать PDF', "PDF o'qish", 'Read PDF')}
                </a>
                <button
                  onClick={() => {
                    fetch(article.pdfUrl)
                      .then(r => r.blob())
                      .then(blob => {
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `${article.title || 'article'}.pdf`
                        a.click()
                        URL.revokeObjectURL(url)
                        articlesApi.download(article.id).catch((err) => console.error('ArticlePage download tracking error:', err))
                      })
                  }}
                  className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border border-border text-foreground font-semibold text-sm hover:bg-muted transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" /> {pick(lang, 'Скачать PDF', 'PDF yuklab olish', 'Download PDF')}
                </button>
              </div>
            )}

            {/* Cite / export citation */}
            <CiteBox articleId={article.id} isUz={isUz} lang={lang} />

            {/* Info card: DOI, Volume, Pages, ISSN */}
            {(article.doi || article.volume || article.pages || article.issn) && (
              <div className="bg-card rounded-2xl p-5 border border-border">
                <h3 className="text-sm font-semibold text-foreground mb-4">{pick(lang, 'Информация', "Ma'lumot", 'Information')}</h3>
                <div className="space-y-3">
                  {article.doi && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">DOI: </span>
                      <span className="text-foreground font-medium break-all">{article.doi}</span>
                    </div>
                  )}
                  {article.volume && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">Том: </span>
                      <span className="text-foreground">{article.volume}</span>
                    </div>
                  )}
                  {article.pages && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">Страницы: </span>
                      <span className="text-foreground">{article.pages}</span>
                    </div>
                  )}
                  {article.issn && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">ISSN: </span>
                      <span className="text-foreground">{article.issn}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Metrics card */}
            {hasMetrics && (
              <div className="bg-card rounded-2xl p-5 border border-border">
                <h3 className="text-sm font-semibold text-foreground mb-4">{pick(lang, 'Метрики', 'Metrikalar', 'Metrics')}</h3>
                <div className="space-y-2.5 text-sm">
                  {metrics.citations > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Цитирования</span>
                      <span className="text-foreground font-medium">{formatNumber(metrics.citations)}</span>
                    </div>
                  )}
                  {metrics.crossref > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">CrossRef</span>
                      <span className="text-foreground font-medium">{formatNumber(metrics.crossref)}</span>
                    </div>
                  )}
                  {metrics.scopus > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Scopus</span>
                      <span className="text-foreground font-medium">{formatNumber(metrics.scopus)}</span>
                    </div>
                  )}
                  {metrics.googleScholar > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Google Scholar</span>
                      <span className="text-foreground font-medium">{formatNumber(metrics.googleScholar)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Authors card */}
            {authors.length > 0 && (
              <div className="bg-card rounded-2xl p-5 border border-border">
                <h3 className="text-sm font-semibold text-foreground mb-4">{pick(lang, 'Авторы', 'Mualliflar', 'Authors')}</h3>
                <div className="space-y-1">
                  {authors.map((author, i) => {
                    const name = typeof author === 'string' ? author : author.name
                    const authorId = typeof author === 'object' ? author.authorId : null
                    const initials = name
                      ? name.split(' ').slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('')
                      : '?'
                    return (
                      <div key={i} className="flex items-center gap-3 py-2">
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          {authorId ? (
                            <Link to={`/authors/${authorId}`} className="text-sm text-foreground hover:text-primary transition-colors block truncate">{name}</Link>
                          ) : (
                            <span className="text-sm text-foreground block truncate">{name}</span>
                          )}
                          {author.affiliation && (
                            <p className="text-xs text-muted-foreground truncate">{author.affiliation}</p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
