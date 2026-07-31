import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Save, ArrowLeft, Loader2 } from 'lucide-react'

import { AdminSidebar } from './AdminSidebar'
import { authorsApi } from '../../lib/api'
import toast from 'react-hot-toast'

export function AuthorForm({ author }) {
  const navigate = useNavigate()
  const isEdit = !!author

  const [name, setName] = useState(author?.name ?? '')
  const [bio, setBio] = useState(author?.bio ?? '')
  const [institution, setInstitution] = useState(author?.institution ?? '')
  const [email, setEmail] = useState(author?.email ?? '')
  const [field, setField] = useState(author?.field ?? '')
  const [location, setLocation] = useState(author?.location ?? '')
  const [avatar, setAvatar] = useState(author?.avatar ?? '')
  const [articles, setArticles] = useState(author?.articles ?? 0)
  const [citations, setCitations] = useState(author?.citations ?? 0)
  const [hIndex, setHIndex] = useState(author?.hIndex ?? 0)
  const [inRating, setInRating] = useState(author?.inRating ?? 0)
  const [orcid, setOrcid] = useState(author?.orcid ?? '')
  const [featured, setFeatured] = useState(author?.featured ?? false)

  // Social links
  const [instagram, setInstagram] = useState(author?.instagram ?? '')
  const [facebook, setFacebook] = useState(author?.facebook ?? '')
  const [telegram, setTelegram] = useState(author?.telegram ?? '')
  const [twitter, setTwitter] = useState(author?.twitter ?? '')
  const [linkedin, setLinkedin] = useState(author?.linkedin ?? '')
  const [website, setWebsite] = useState(author?.website ?? '')
  const [googleScholar, setGoogleScholar] = useState(author?.googleScholar ?? '')
  const [scopusId, setScopusId] = useState(author?.scopusId ?? '')
  const [researchGate, setResearchGate] = useState(author?.researchGate ?? '')

  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Введите имя'); return }
    setSaving(true)
    const payload = {
      name, bio, institution, email, field, location, avatar,
      articles: Number(articles) || 0,
      citations: Number(citations) || 0,
      hIndex: Number(hIndex) || 0,
      inRating: Number(inRating) || 0,
      orcid, featured,
      instagram, facebook, telegram, twitter, linkedin, website, googleScholar, scopusId, researchGate,
    }
    try {
      if (isEdit) {
        await authorsApi.update(author.id, payload)
        toast.success('Автор обновлён')
      } else {
        await authorsApi.create(payload)
        toast.success('Автор создан')
      }
      navigate('/admin/authors')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Ошибка')
    } finally {
      setSaving(false)
    }
  }

  const textFields = [
    { label: 'Полное имя *', val: name, set: setName, ph: 'Иван Иванов' },
    { label: 'Организация', val: institution, set: setInstitution, ph: 'НУУ, Ташкент' },
    { label: 'Email', val: email, set: setEmail, ph: 'author@example.com' },
    { label: 'Научная область', val: field, set: setField, ph: 'Биология' },
    { label: 'Местоположение', val: location, set: setLocation, ph: 'Узбекистан, Ташкент' },
    { label: 'Фото (URL)', val: avatar, set: setAvatar, ph: 'https://res.cloudinary.com/...' },
    { label: 'ORCID', val: orcid, set: setOrcid, ph: '0000-0002-1234-5678' },
  ]

  const numberFields = [
    { label: 'Кол-во статей', val: articles, set: setArticles },
    { label: 'Цитирования', val: citations, set: setCitations },
    { label: 'h-Index', val: hIndex, set: setHIndex },
    { label: 'inRating', val: inRating, set: setInRating },
  ]

  const socialFields = [
    { label: 'Instagram', val: instagram, set: setInstagram, ph: 'https://instagram.com/username' },
    { label: 'Facebook', val: facebook, set: setFacebook, ph: 'https://facebook.com/username' },
    { label: 'Telegram', val: telegram, set: setTelegram, ph: 'https://t.me/username' },
    { label: 'Twitter / X', val: twitter, set: setTwitter, ph: 'https://x.com/username' },
    { label: 'LinkedIn', val: linkedin, set: setLinkedin, ph: 'https://linkedin.com/in/username' },
    { label: 'Веб-сайт', val: website, set: setWebsite, ph: 'https://example.com' },
    { label: 'Google Scholar', val: googleScholar, set: setGoogleScholar, ph: 'https://scholar.google.com/citations?user=...' },
    { label: 'Scopus ID', val: scopusId, set: setScopusId, ph: '57200000000' },
    { label: 'ResearchGate', val: researchGate, set: setResearchGate, ph: 'https://researchgate.net/profile/...' },
  ]

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-6">
            <Link to="/admin/authors" className="p-2 rounded-xl hover:bg-muted transition-all">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">{isEdit ? 'Редактировать автора' : 'Новый автор'}</h1>
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic info */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Основная информация</h2>
              {textFields.map(({ label, val, set, ph }) => (
                <div key={label}>
                  <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                  <input type="text" value={val} onChange={(e) => set(e.target.value)} placeholder={ph} className="input-base" />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Биография</label>
                <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} placeholder="Об авторе..." className="input-base resize-none" />
              </div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="w-4 h-4 accent-primary" />
                <span className="text-sm text-foreground">Избранный автор</span>
              </label>
            </div>

            {/* Metrics */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Метрики</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {numberFields.map(({ label, val, set }) => (
                  <div key={label}>
                    <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                    <input type="number" value={val} onChange={(e) => set(e.target.value)} min="0" className="input-base" />
                  </div>
                ))}
              </div>
            </div>

            {/* Social links */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Социальные сети и профили</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {socialFields.map(({ label, val, set, ph }) => (
                  <div key={label}>
                    <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                    <input type="text" value={val} onChange={(e) => set(e.target.value)} placeholder={ph} className="input-base" />
                  </div>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-colors disabled:opacity-60">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isEdit ? 'Сохранить' : 'Создать'}
              </button>
              <button type="button" onClick={() => navigate('/admin/authors')} className="px-6 py-2.5 rounded-xl border border-border text-foreground hover:bg-muted transition-colors">Отмена</button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
