import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Save, ArrowLeft, Loader2 } from 'lucide-react'

import { AdminSidebar } from './AdminSidebar'
import { categoriesApi } from '../../lib/api'
import toast from 'react-hot-toast'

export function CategoryForm({ category }) {
  const navigate = useNavigate()
  const isEdit = !!category

  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Введите название'); return }
    setSaving(true)
    try {
      if (isEdit) {
        await categoriesApi.update(category.id, { name, icon })
        toast.success('Категория обновлена')
      } else {
        await categoriesApi.create({ name, icon })
        toast.success('Категория создана')
      }
      navigate('/admin/categories')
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
        <div className="max-w-md">
          <div className="flex items-center gap-3 mb-6">
            <Link to="/admin/categories" className="p-2 rounded-xl hover:bg-muted transition-all">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">{isEdit ? 'Редактировать категорию' : 'Новая категория'}</h1>
          </div>
          <form onSubmit={handleSubmit} className="bg-card rounded-2xl border border-border p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Название *</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Биология" className="input-base" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Иконка (emoji или Lucide-name)</label>
              <input type="text" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="FlaskConical" className="input-base" />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="flex items-center gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isEdit ? 'Сохранить' : 'Создать'}
              </button>
              <button type="button" variant="outline" onClick={() => navigate('/admin/categories')}>Отмена</button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
