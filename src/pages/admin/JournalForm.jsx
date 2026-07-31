import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Save, ArrowLeft, Loader2, Upload, X } from 'lucide-react'

import { AdminSidebar } from './AdminSidebar'
import { journalsApi, uploadApi, categoriesApi } from '../../lib/api'
import toast from 'react-hot-toast'

export function JournalForm({ journal }) {
  const navigate = useNavigate()
  const isEdit = !!journal

  const [name, setName] = useState(journal?.name ?? journal?.title ?? '')
  const [description, setDescription] = useState(journal?.description ?? '')
  const [issn, setIssn] = useState(journal?.issn ?? '')
  const [cover, setCover] = useState(journal?.cover ?? '')
  const [categoryId, setCategoryId] = useState(journal?.categoryId ?? journal?.Category?.id ?? '')
  const [categories, setCategories] = useState([])
  const [color, setColor] = useState(journal?.color ?? '#000000')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    categoriesApi.list()
      .then(r => { const d = r.data; setCategories(Array.isArray(d) ? d : d.categories ?? d.data ?? []) })
      .catch((err) => console.error('JournalForm categories load error:', err))
  }, [])

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res = await uploadApi.upload(file)
      setCover(res.data.url)
      toast.success('Обложка загружена')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка загрузки')
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Введите название'); return }
    setSaving(true)
    const payload = { name, description, issn, cover, color, categoryId: categoryId || null }
    try {
      if (isEdit) {
        await journalsApi.update(journal.id, payload)
        toast.success('Журнал обновлён')
      } else {
        await journalsApi.create(payload)
        toast.success('Журнал создан')
      }
      navigate('/admin/journals')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка')
    } finally {
      setSaving(false)
    }
  }

  const fields = [
    { label: 'Название *', value: name, set: setName, placeholder: 'Название журнала' },
    { label: 'ISSN', value: issn, set: setIssn, placeholder: '0000-0000' },
  ]

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
            <Link to="/admin/journals" className="p-2 rounded-xl hover:bg-muted transition-all">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">{isEdit ? 'Редактировать журнал' : 'Новый журнал'}</h1>
          </div>
          <form onSubmit={handleSubmit} className="bg-card rounded-2xl border border-border p-6 space-y-4">
            {fields.map(({ label, value, set, placeholder }) => (
              <div key={label}>
                <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                <input
                  type="text"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  placeholder={placeholder}
                  className="input-base"
                />
              </div>
            ))}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Категория</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="input-base"
              >
                <option value="">— Без категории —</option>
                {categories.map(c => (
                  <option key={c.id ?? c._id} value={c.id ?? c._id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Описание</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="Краткое описание журнала..."
                className="input-base resize-none"
              />
            </div>

            {/* Цвет журнала */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Цвет журнала</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-16 h-10 p-1 rounded-xl border border-border bg-background cursor-pointer"
              />
            </div>

            {/* Обложка */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Обложка</label>
              {cover && (
                <div className="relative inline-block mb-3">
                  <img src={cover} alt="Обложка" className="w-32 h-44 object-cover rounded-xl border border-border" />
                  <button type="button" onClick={() => setCover('')}
                    className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
              <label className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-border cursor-pointer hover:bg-muted transition-colors w-fit text-sm text-muted-foreground">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Загрузка...' : 'Выбрать файл'}
                <input type="file" accept="image/*" onChange={handleUpload} className="hidden" disabled={uploading} />
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isEdit ? 'Сохранить' : 'Создать'}
              </button>
              <button type="button" onClick={() => navigate('/admin/journals')}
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
