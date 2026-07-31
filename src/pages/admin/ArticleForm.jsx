import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Save, ArrowLeft, Loader2, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'

import { AdminSidebar } from './AdminSidebar'
import { articlesApi, categoriesApi, journalsApi } from '../../lib/api'
import toast from 'react-hot-toast'

export function ArticleForm({ article }) {
  const navigate = useNavigate()
  const isEdit = !!article

  const [title, setTitle] = useState(article?.title ?? '')
  const [abstract, setAbstract] = useState(article?.abstract ?? '')
  const [content, setContent] = useState(
    Array.isArray(article?.content)
      ? article.content.map(c => c.text || '').join('\n\n')
      : ''
  )
  const [category, setCategory] = useState(article?.categoryName ?? '')
  const [journalId, setJournalId] = useState(
    article?.journal?.id ?? article?.journalId ?? ''
  )
  const [keywords, setKeywords] = useState(article?.keywords ?? [])
  const [kwInput, setKwInput] = useState('')

  // Authors
  const [authors, setAuthors] = useState(
    Array.isArray(article?.authors) ? article.authors : []
  )

  // Bibliographic fields
  const [doi, setDoi] = useState(article?.doi ?? '')
  const [issn, setIssn] = useState(article?.issn ?? '')
  const [volume, setVolume] = useState(article?.volume ?? '')
  const [pages, setPages] = useState(article?.pages ?? '')
  const [publishedAt, setPublishedAt] = useState(
    article?.publishedAt ? article.publishedAt.slice(0, 10) : ''
  )
  const [coverImage, setCoverImage] = useState(article?.coverImage ?? '')
  const [status, setStatus] = useState(article?.status ?? 'approved')

  // Sources
  const [sources, setSources] = useState(
    Array.isArray(article?.sources) ? article.sources : []
  )

  const [saving, setSaving] = useState(false)
  const [categories, setCategories] = useState([])
  const [journals, setJournals] = useState([])

  useEffect(() => {
    categoriesApi.list().then(r => { const d = r.data; setCategories(Array.isArray(d) ? d : d.categories ?? []) })
    journalsApi.list().then(r => { const d = r.data; setJournals(Array.isArray(d) ? d : d.journals ?? []) })
  }, [])

  function addKeyword() {
    const kw = kwInput.trim()
    if (!kw || keywords.includes(kw)) return
    setKeywords([...keywords, kw])
    setKwInput('')
  }

  function updateAuthor(i, field, val) {
    setAuthors(authors.map((a, idx) => idx === i ? { ...a, [field]: val } : a))
  }

  function addAuthor() {
    setAuthors([...authors, { name: '', affiliation: '', email: '' }])
  }

  function removeAuthor(i) {
    setAuthors(authors.filter((_, idx) => idx !== i))
  }

  function updateSource(i, field, val) {
    setSources(sources.map((s, idx) => idx === i ? { ...s, [field]: val } : s))
  }

  function addSource() {
    setSources([...sources, { name: '', url: '' }])
  }

  function removeSource(i) {
    setSources(sources.filter((_, idx) => idx !== i))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!title.trim()) { toast.error('Введите заголовок'); return }
    setSaving(true)
    const payload = {
      title, abstract,
      content: content.trim() ? [{ heading: '', text: content.trim() }] : [],
      categoryName: category || undefined,
      journalId: journalId || undefined,
      keywords,
      authors,
      sources,
      doi: doi || undefined,
      issn: issn || undefined,
      volume: volume || undefined,
      pages: pages || undefined,
      publishedAt: publishedAt || undefined,
      coverImage: coverImage || undefined,
      status,
    }
    try {
      if (isEdit) {
        await articlesApi.update(article.id, payload)
        toast.success('Статья обновлена')
      } else {
        await articlesApi.create(payload)
        toast.success('Статья создана')
      }
      navigate('/admin/articles')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-6">
            <Link to="/admin/articles" className="p-2 rounded-xl hover:bg-muted transition-all">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">{isEdit ? 'Редактировать статью' : 'Новая статья'}</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Основная информация */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Основная информация</h2>
              <Field label="Заголовок *">
                <input type="text" value={title} onChange={e => setTitle(e.target.value)}
                  placeholder="Название научной статьи" className="input-base" />
              </Field>
              <Field label="Аннотация">
                <textarea value={abstract} onChange={e => setAbstract(e.target.value)}
                  rows={4} placeholder="Краткое описание..." className="input-base resize-none" />
              </Field>
              <Field label="Содержание">
                <textarea value={content} onChange={e => setContent(e.target.value)}
                  rows={8} placeholder="Полный текст статьи..." className="input-base resize-y" />
              </Field>
            </div>

            {/* Классификация */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Классификация</h2>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Статус">
                  <select value={status} onChange={e => setStatus(e.target.value)} className="input-base">
                    <option value="approved">Одобрена</option>
                    <option value="draft">Черновик</option>
                    <option value="pending">На проверке</option>
                    <option value="rejected">Отклонена</option>
                  </select>
                </Field>
                <Field label="Категория">
                  <select value={category} onChange={e => setCategory(e.target.value)} className="input-base">
                    <option value="">Выберите категорию</option>
                    {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Журнал">
                <select value={journalId} onChange={e => setJournalId(e.target.value)} className="input-base">
                  <option value="">Без журнала</option>
                  {journals.map(j => <option key={j.id} value={j.id}>{j.title || j.name}</option>)}
                </select>
              </Field>
              <Field label="Ключевые слова">
                <div className="flex gap-2 mb-2">
                  <input type="text" value={kwInput} onChange={e => setKwInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addKeyword() } }}
                    placeholder="Добавить ключевое слово..." className="input-base flex-1" />
                  <button type="button" onClick={addKeyword} className="shrink-0 p-2 rounded-xl border border-border hover:bg-muted">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {keywords.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {keywords.map(kw => (
                      <span key={kw} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                        {kw}
                        <button type="button" onClick={() => setKeywords(keywords.filter(k => k !== kw))}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </Field>
            </div>

            {/* Библиографические данные */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Библиографические данные</h2>
              <div className="grid grid-cols-2 gap-4">
                <Field label="DOI">
                  <input type="text" value={doi} onChange={e => setDoi(e.target.value)}
                    placeholder="10.xxxx/xxxxx" className="input-base" />
                </Field>
                <Field label="ISSN">
                  <input type="text" value={issn} onChange={e => setIssn(e.target.value)}
                    placeholder="XXXX-XXXX" className="input-base" />
                </Field>
                <Field label="Том / Выпуск">
                  <input type="text" value={volume} onChange={e => setVolume(e.target.value)}
                    placeholder="Vol. 5, No. 2" className="input-base" />
                </Field>
                <Field label="Страницы">
                  <input type="text" value={pages} onChange={e => setPages(e.target.value)}
                    placeholder="1–12" className="input-base" />
                </Field>
                <Field label="Дата публикации">
                  <input type="date" value={publishedAt} onChange={e => setPublishedAt(e.target.value)}
                    className="input-base" />
                </Field>
                <Field label="Обложка (URL)">
                  <input type="text" value={coverImage} onChange={e => setCoverImage(e.target.value)}
                    placeholder="https://..." className="input-base" />
                </Field>
              </div>
            </div>

            {/* Авторы */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Авторы</h2>
                <button type="button" onClick={addAuthor}
                  className="flex items-center gap-1.5 text-xs text-primary hover:underline">
                  <Plus className="w-3.5 h-3.5" /> Добавить
                </button>
              </div>
              {authors.length === 0 && (
                <p className="text-sm text-muted-foreground">Авторы не добавлены</p>
              )}
              {authors.map((a, i) => (
                <div key={i} className="grid grid-cols-3 gap-3 items-start">
                  <input type="text" value={a.name} onChange={e => updateAuthor(i, 'name', e.target.value)}
                    placeholder="ФИО" className="input-base" />
                  <input type="text" value={a.affiliation} onChange={e => updateAuthor(i, 'affiliation', e.target.value)}
                    placeholder="Организация" className="input-base" />
                  <div className="flex gap-2">
                    <input type="email" value={a.email} onChange={e => updateAuthor(i, 'email', e.target.value)}
                      placeholder="Email" className="input-base flex-1" />
                    <button type="button" onClick={() => removeAuthor(i)}
                      className="shrink-0 p-2 text-red-400 hover:text-red-600 transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Источники */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Источники / Литература</h2>
                <button type="button" onClick={addSource}
                  className="flex items-center gap-1.5 text-xs text-primary hover:underline">
                  <Plus className="w-3.5 h-3.5" /> Добавить
                </button>
              </div>
              {sources.length === 0 && (
                <p className="text-sm text-muted-foreground">Источники не добавлены</p>
              )}
              {sources.map((s, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <input type="text" value={s.name} onChange={e => updateSource(i, 'name', e.target.value)}
                    placeholder="Название источника" className="input-base flex-1" />
                  <input type="text" value={s.url} onChange={e => updateSource(i, 'url', e.target.value)}
                    placeholder="URL (необязательно)" className="input-base flex-1" />
                  <button type="button" onClick={() => removeSource(i)}
                    className="shrink-0 p-2 text-red-400 hover:text-red-600 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button type="submit" disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isEdit ? 'Сохранить изменения' : 'Создать статью'}
              </button>
              <button type="button" onClick={() => navigate('/admin/articles')}
                className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-muted transition-colors">
                Отмена
              </button>
            </div>

          </form>
        </div>
      </main>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
      {children}
    </div>
  )
}
