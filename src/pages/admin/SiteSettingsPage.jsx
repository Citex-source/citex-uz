import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Save, Settings, Loader } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

// Ключи должны совпадать с whitelist бэка (routes/settings.js ALLOWED_SETTINGS),
// иначе PUT молча отбрасывает поля (siteDescription/contactEmail/contactPhone).
const DEFAULTS = { siteName: 'CiteX', siteDescription: 'Научная Электронная Библиотека', contactEmail: 'info@citex.uz', contactPhone: '+998 71 123 45 67', address: 'Ташкент, Узбекистан' }

export default function SiteSettingsPage() {
  const [form, setForm] = useState(DEFAULTS)
  const [saving, setSaving] = useState(false)
  const update = (k, v) => setForm({ ...form, [k]: v })

  useEffect(() => {
    api.get('/settings').then((r) => {
      if (r.data && typeof r.data === 'object') setForm((f) => ({ ...f, ...r.data }))
    }).catch((err) => console.error('SiteSettingsPage settings load error:', err))
  }, [])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.put('/settings', form)
      toast.success('Настройки сохранены')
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
      <h1 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-2"><Settings size={24} className="text-primary" /> Настройки сайта</h1>
      <form onSubmit={handleSave} className="bg-card rounded-xl border border-border shadow-sm p-6 max-w-2xl space-y-4">
        <div><label className="text-sm font-medium text-foreground block mb-1">Название сайта</label>
          <input type="text" value={form.siteName} onChange={(e) => update('siteName', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Описание</label>
          <input type="text" value={form.siteDescription} onChange={(e) => update('siteDescription', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Email</label>
          <input type="email" value={form.contactEmail} onChange={(e) => update('contactEmail', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Телефон</label>
          <input type="text" value={form.contactPhone} onChange={(e) => update('contactPhone', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
        <div><label className="text-sm font-medium text-foreground block mb-1">Адрес</label>
          <input type="text" value={form.address} onChange={(e) => update('address', e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-border text-sm focus:outline-none focus:border-primary" /></div>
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
