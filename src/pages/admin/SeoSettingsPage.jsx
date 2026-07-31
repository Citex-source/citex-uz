import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Save, Search, Loader } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

// Ключи seoTitle/seoDescription/seoKeywords — точно как в whitelist бэка,
// иначе PUT молча отбрасывал siteTitle/keywords, а siteDescription затирал
// описание сайта (коллизия ключей).
const DEFAULTS = {
  seoTitle: 'CiteX — Научная Электронная Библиотека',
  seoDescription: 'Крупнейшая научная электронная библиотека Узбекистана',
  seoKeywords: 'научные статьи, журналы, библиотека, Узбекистан, исследования',
}

export default function SeoSettingsPage() {
  const [form, setForm] = useState(DEFAULTS)
  const [saving, setSaving] = useState(false)
  const update = (k, v) => setForm({ ...form, [k]: v })

  useEffect(() => {
    api.get('/settings').then((r) => {
      if (r.data && typeof r.data === 'object') setForm((f) => ({ ...f, ...r.data }))
    }).catch((err) => console.error('SeoSettingsPage settings load error:', err))
  }, [])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.put('/settings', form)
      toast.success('SEO настройки сохранены')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка сохранения настроек')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-2"><Search size={24} className="text-primary" /> SEO настройки</h1>
      <form onSubmit={handleSave} className="bg-card rounded-xl border border-border shadow-sm p-6 max-w-2xl space-y-4">
        <div><label className="text-sm font-medium text-foreground block mb-1">Заголовок сайта (title)</label>
          <input type="text" value={form.seoTitle} onChange={(e) => update('seoTitle', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Описание сайта (meta description)</label>
          <textarea value={form.seoDescription} onChange={(e) => update('seoDescription', e.target.value)} rows={3} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Ключевые слова (meta keywords)</label>
          <input type="text" value={form.seoKeywords} onChange={(e) => update('seoKeywords', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div className="bg-surface-alt rounded-lg p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground mb-1">Предпросмотр в Google:</p>
          <p className="text-blue-600 text-sm">{form.seoTitle}</p>
          <p className="text-green-700 text-xs">https://citex.uz</p>
          <p className="text-muted-foreground">{form.seoDescription}</p>
        </div>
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
