import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Save, Loader2 } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

export default function BlogEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = !id

  const [form, setForm] = useState({
    title: '', titleUz: '',
    excerpt: '', excerptUz: '',
    content: '', contentUz: '',
    category: 'Новости', categoryUz: 'Yangiliklar',
    coverImage: '', author: 'CiteX',
    status: 'draft',
  })
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isNew) {
      api.get(`/blog/admin/${id}`)
        .then((res) => {
          const post = res.data
          if (post) setForm({
            title: post.title || '', titleUz: post.titleUz || '',
            excerpt: post.excerpt || '', excerptUz: post.excerptUz || '',
            content: post.content || '', contentUz: post.contentUz || '',
            category: post.category || 'Новости', categoryUz: post.categoryUz || '',
            coverImage: post.coverImage || '', author: post.author || 'CiteX',
            status: post.status || 'draft',
          })
        })
        .finally(() => setLoading(false))
    }
  }, [id, isNew])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Заголовок обязателен')
    setSaving(true)
    try {
      if (isNew) {
        await api.post('/blog', form)
        toast.success('Пост создан')
      } else {
        await api.put(`/blog/${id}`, form)
        toast.success('Пост обновлён')
      }
      navigate('/admin/blog')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка сохранения')
    } finally {
      setSaving(false)
    }
  }

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  if (loading) return <div className="min-h-screen bg-background flex"><AdminSidebar /><main className="flex-1 ml-60 p-8"><div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={24} /></div></main></div>

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <div className="max-w-3xl">
      <button onClick={() => navigate('/admin/blog')} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4 cursor-pointer">
        <ArrowLeft size={14} /> Назад к блогу
      </button>

      <h1 className="text-xl font-bold text-foreground mb-6">{isNew ? 'Новый пост' : 'Редактировать пост'}</h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Заголовок (RU) *</label>
            <input value={form.title} onChange={set('title')} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Sarlavha (UZ)</label>
            <input value={form.titleUz} onChange={set('titleUz')} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Описание (RU)</label>
            <textarea value={form.excerpt} onChange={set('excerpt')} rows={2} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Tavsif (UZ)</label>
            <textarea value={form.excerptUz} onChange={set('excerptUz')} rows={2} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Контент (RU) — HTML</label>
          <textarea value={form.content} onChange={set('content')} rows={8} className="w-full px-3 py-2 border border-border rounded-lg text-sm font-mono focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-y" />
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Kontent (UZ) — HTML</label>
          <textarea value={form.contentUz} onChange={set('contentUz')} rows={8} className="w-full px-3 py-2 border border-border rounded-lg text-sm font-mono focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-y" />
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Категория (RU)</label>
            <input value={form.category} onChange={set('category')} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Kategoriya (UZ)</label>
            <input value={form.categoryUz} onChange={set('categoryUz')} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Автор</label>
            <input value={form.author} onChange={set('author')} className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Обложка (URL)</label>
          <input value={form.coverImage} onChange={set('coverImage')} placeholder="https://..." className="w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Статус</label>
          <select value={form.status} onChange={set('status')} className="px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none">
            <option value="draft">Черновик</option>
            <option value="published">Опубликован</option>
          </select>
        </div>

        <button type="submit" disabled={saving} className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {isNew ? 'Создать' : 'Сохранить'}
        </button>
      </form>
    </div>
      </main>
    </div>
  )
}
