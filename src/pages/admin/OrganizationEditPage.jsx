import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Save, ArrowLeft, Loader2 } from 'lucide-react'
import { organizationsApi } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'
import toast from 'react-hot-toast'

export default function OrganizationEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = !!id

  const [name, setName] = useState('')
  const [short, setShort] = useState('')
  const [city, setCity] = useState('')
  const [logo, setLogo] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (id) {
      organizationsApi.list()
        .then(r => {
          const list = Array.isArray(r.data) ? r.data : r.data?.organizations ?? []
          const org = list.find(o => String(o.id) === String(id))
          if (org) {
            setName(org.name ?? '')
            setShort(org.short ?? '')
            setCity(org.city ?? '')
            setLogo(org.logo ?? '')
            setAddress(org.address ?? '')
            setPhone(org.phone ?? '')
            setEmail(org.email ?? '')
            setWebsite(org.website ?? '')
            setDescription(org.description ?? '')
          }
        })
        .finally(() => setLoading(false))
    }
  }, [id])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Введите название'); return }
    setSaving(true)
    const payload = { name, short, city, logo, address, phone, email, website, description }
    try {
      if (isEdit) {
        await organizationsApi.update(id, payload)
        toast.success('Организация обновлена')
      } else {
        await organizationsApi.create(payload)
        toast.success('Организация создана')
      }
      navigate('/admin/organizations')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex">
        <AdminSidebar />
        <main className="flex-1 ml-60 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-xl">
          <div className="flex items-center gap-3 mb-6">
            <Link to="/admin/organizations" className="p-2 rounded-xl hover:bg-muted transition-all">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">
              {isEdit ? 'Редактировать организацию' : 'Новая организация'}
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="bg-card rounded-2xl border border-border p-6 space-y-4">
            {[
              { label: 'Название *', value: name, set: setName, placeholder: 'Полное название организации' },
              { label: 'Аббревиатура', value: short, set: setShort, placeholder: 'Краткое название' },
              { label: 'Город', value: city, set: setCity, placeholder: 'Город' },
              { label: 'Логотип (URL)', value: logo, set: setLogo, placeholder: 'https://...' },
              { label: 'Адрес', value: address, set: setAddress, placeholder: 'Адрес организации' },
              { label: 'Телефон', value: phone, set: setPhone, placeholder: '+7 (___) ___-__-__' },
              { label: 'Email', value: email, set: setEmail, placeholder: 'info@example.com' },
              { label: 'Веб-сайт', value: website, set: setWebsite, placeholder: 'https://example.com' },
            ].map(({ label, value, set, placeholder }) => (
              <div key={label}>
                <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                <input
                  type="text"
                  value={value}
                  onChange={e => set(e.target.value)}
                  placeholder={placeholder}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
              </div>
            ))}

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Описание</label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={4}
                placeholder="Описание организации..."
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isEdit ? 'Сохранить' : 'Создать'}
              </button>
              <Link
                to="/admin/organizations"
                className="flex items-center px-5 py-2.5 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Отмена
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
