import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Save, ArrowLeft, Loader } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

export default function PageEditPage() {
  const navigate = useNavigate()
  const { slug } = useParams()
  const isNew = !slug || slug === 'new'
  const [form, setForm] = useState({ title: '', slug: isNew ? '' : slug, content: '', metaTitle: '', metaDescription: '' })
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    if (isNew) return
    api.get(`/pages/${slug}`)
      .then((r) => {
        const p = r.data
        setForm({
          title: p.title || '',
          slug: p.slug || slug,
          content: p.content || '',
          metaTitle: p.seo?.metaTitle || p.seo?.title || '',
          metaDescription: p.seo?.metaDescription || p.seo?.description || '',
        })
      })
      .catch((err) => { console.error('PageEditPage load error:', err); toast.error('Страница не найдена') })
      .finally(() => setLoading(false))
  }, [slug])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Введите заголовок')
    setSaving(true)
    try {
      const payload = {
        title: form.title,
        slug: form.slug || form.title.toLowerCase().replace(/\s+/g, '-'),
        content: form.content,
        published: true,
        seo: { metaTitle: form.metaTitle, metaDescription: form.metaDescription },
      }
      if (isNew) {
        await api.post('/pages', payload)
      } else {
        await api.put(`/pages/${slug}`, payload)
      }
      toast.success('Страница сохранена')
      navigate('/admin/pages')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка сохранения')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex">
        <AdminSidebar />
        <main className="flex-1 ml-60 p-8">
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-4 cursor-pointer"><ArrowLeft size={16} /> Назад</button>
      <h1 className="text-2xl font-bold text-foreground mb-6">Редактирование страницы</h1>
      <form onSubmit={handleSave} className="bg-card rounded-xl border border-border shadow-sm p-6 max-w-3xl space-y-4">
        <div><label className="text-sm font-medium text-foreground block mb-1">Заголовок</label>
          <input type="text" value={form.title} onChange={(e) => update('title', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Slug (URL)</label>
          <input type="text" value={form.slug} onChange={(e) => update('slug', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary font-mono" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Содержание</label>
          <textarea value={form.content} onChange={(e) => update('content', e.target.value)} rows={12} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <h3 className="text-sm font-semibold text-foreground pt-2">SEO</h3>
        <div><label className="text-sm font-medium text-foreground block mb-1">Meta Title</label>
          <input type="text" value={form.metaTitle} onChange={(e) => update('metaTitle', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Meta Description</label>
          <textarea value={form.metaDescription} onChange={(e) => update('metaDescription', e.target.value)} rows={3} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <button type="submit" disabled={saving} className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white text-sm rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-60 cursor-pointer">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Сохранение...' : 'Сохранить'}
        </button>
      </form>
    </motion.div>
      </main>
    </div>
  )
}
