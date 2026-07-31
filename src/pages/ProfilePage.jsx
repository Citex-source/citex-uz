import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { User, Mail, Lock, LogOut, Save, Camera, ShieldCheck, Loader2, Eye, EyeOff, CreditCard, Crown, Link2, Unlink } from 'lucide-react'
import { GoogleLogin } from '@react-oauth/google'

import { useAuth } from '../context/AuthContext'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'
import { pricingPlans, CURRENCIES } from '../data/pricingPlans'
import { authApi } from '../lib/api'
import { uploadAvatar } from '../api/upload'
import AvatarCropModal from '../components/AvatarCropModal'
import toast from 'react-hot-toast'

export function ProfilePage() {
  const { user, setUser, logout } = useAuth()
  const { lang, t } = useI18n()
  const navigate = useNavigate()

  const isUz = lang === 'uz'
  useDocumentMeta({
    title: pick(lang, 'Профиль', 'Profil', 'Profile'),
    description: pick(lang, 'Ваш профиль на CiteX.', 'Sizning CiteX profilingiz.', 'Your CiteX profile.'),
  })

  const [name, setName] = useState(user?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState(null) // мгновенный локальный превью до заливки
  const [cropFile, setCropFile] = useState(null)           // файл, открытый в редакторе-кружке
  const avatarInputRef = useRef(null)

  // Выбор файла → открываем круглый редактор (кроп), а не грузим сразу
  function handleAvatarChange(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // позволяет выбрать тот же файл повторно
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error(pick(lang, 'Выберите изображение', 'Faqat rasm tanlang', 'Select an image')); return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(pick(lang, 'Изображение не больше 5 МБ', 'Rasm 5MB dan kichik bo\'lsin', 'Image must be under 5 MB')); return
    }
    setCropFile(file) // → откроется AvatarCropModal
  }

  // Приходит обрезанный blob из редактора → мгновенный превью + заливка
  async function uploadCropped(blob) {
    const localUrl = URL.createObjectURL(blob)
    setAvatarPreview(localUrl) // показываем сразу
    setUploadingAvatar(true)
    try {
      const url = await uploadAvatar(blob)
      const res = await authApi.updateMe({ avatar: url })
      setUser(res.data)          // глобально (шапка + профиль) обновляется сразу
      setCropFile(null)
      setAvatarPreview(null)
      URL.revokeObjectURL(localUrl)
      toast.success(pick(lang, 'Аватар обновлён', 'Avatar yangilandi', 'Avatar updated'))
    } catch (err) {
      setAvatarPreview(null)
      URL.revokeObjectURL(localUrl)
      toast.error(err?.response?.data?.message || pick(lang, 'Не удалось загрузить аватар', 'Avatarni yuklab bo\'lmadi', 'Failed to upload avatar'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [changingPw, setChangingPw] = useState(false)
  const [pwStep, setPwStep] = useState('idle')
  const [pwCode, setPwCode] = useState('')

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (!name.trim()) { toast.error(pick(lang, 'Имя не может быть пустым', 'Ism bo\'sh bo\'lishi mumkin emas', 'Name cannot be empty')); return }
    setSaving(true)
    try {
      const res = await authApi.updateMe({ name })
      setUser(res.data)
      toast.success(pick(lang, 'Профиль сохранён', 'Profil saqlandi', 'Profile saved'))
    } catch {
      toast.error(pick(lang, 'Ошибка сохранения', 'Saqlashda xatolik', 'Error saving'))
    } finally {
      setSaving(false)
    }
  }

  const [linkingGoogle, setLinkingGoogle] = useState(false)
  async function handleLinkGoogle(credential) {
    if (!credential) return
    setLinkingGoogle(true)
    try {
      const res = await authApi.linkGoogle(credential)
      setUser(res.data.user)
      toast.success(pick(lang, 'Google привязан', 'Google muvaffaqiyatli ulandi', 'Google linked'))
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка привязки', 'Ulashda xatolik', 'Linking error'))
    } finally {
      setLinkingGoogle(false)
    }
  }
  async function handleUnlinkGoogle() {
    if (!confirm(pick(lang, 'Отвязать Google аккаунт?', 'Google hisobini uzasizmi?', 'Unlink Google account?'))) return
    setLinkingGoogle(true)
    try {
      const res = await authApi.unlinkGoogle()
      setUser(res.data.user)
      toast.success(pick(lang, 'Google отвязан', 'Google uzildi', 'Google unlinked'))
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка', 'Xatolik', 'Error'))
    } finally {
      setLinkingGoogle(false)
    }
  }

  async function handleRequestCode(e) {
    e.preventDefault()
    if (!currentPw) { toast.error(pick(lang, 'Введите текущий пароль', 'Joriy parolni kiriting', 'Enter your current password')); return }
    setChangingPw(true)
    try {
      await authApi.requestChangePasswordCode(currentPw)
      setPwStep('code')
      toast.success(pick(lang, 'Код отправлен на email', 'Kod emailga yuborildi', 'Code sent to email'))
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка', 'Xatolik', 'Error'))
    } finally {
      setChangingPw(false)
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    if (!pwCode) { toast.error(pick(lang, 'Введите код', 'Kodni kiriting', 'Enter the code')); return }
    if (!newPw || newPw.length < 8) { toast.error(pick(lang, 'Пароль минимум 8 символов', 'Parol kamida 8 belgi', 'Password must be at least 8 characters')); return }
    if (newPw !== confirmPw) { toast.error(pick(lang, 'Пароли не совпадают', 'Parollar mos kelmaydi', 'Passwords do not match')); return }
    setChangingPw(true)
    try {
      await authApi.changePassword(pwCode, newPw)
      toast.success(pick(lang, 'Пароль изменён', 'Parol o\'zgartirildi', 'Password changed'))
      setPwStep('idle')
      setCurrentPw(''); setNewPw(''); setConfirmPw(''); setPwCode('')
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Неверный код', 'Noto\'g\'ri kod', 'Invalid code'))
    } finally {
      setChangingPw(false)
    }
  }

  function handleLogout() {
    logout()
    navigate('/')
    toast.success(pick(lang, 'Вы вышли из аккаунта', 'Siz hisobdan chiqdingiz', 'You have logged out'))
  }

  if (!user) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">{pick(lang, 'Войдите, чтобы просмотреть профиль', 'Profilni ko\'rish uchun kiring', 'Sign in to view your profile')}</p>
          <button
            onClick={() => navigate('/login')}
            className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            {pick(lang, 'Войти', 'Kirish', 'Sign in')}
          </button>
        </div>
      </div>
    )
  }

  const initials = (user.name || '').split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
  const roleLabels = pick(lang,
    { user: 'Пользователь', admin: 'Администратор', superadmin: 'Суперадмин' },
    { user: 'Foydalanuvchi', admin: 'Administrator', superadmin: 'Superadmin' },
    { user: 'User', admin: 'Administrator', superadmin: 'Superadmin' })

  const subExpired = user.subscription?.expiresAt && new Date(user.subscription.expiresAt) < new Date()
  const subActive = user.subscription?.plan !== 'none' && user.subscription?.status === 'active' && !subExpired
  const [currency, setCurrency] = useState(() => { try { return localStorage.getItem('sc_cur_v2') || null } catch { return null } })
  useEffect(() => { if (currency) return; fetch('/api/geo').then(r => r.json()).then(d => setCurrency(d?.currency || 'USD')).catch(() => setCurrency('USD')) }, [])
  const curr = currency || 'UZS'
  const curInfo = CURRENCIES[curr] || CURRENCIES.UZS

  const btnPrimary = "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
  const btnOutline = "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors disabled:opacity-50"
  const btnDestructive = "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-destructive text-destructive-foreground text-sm font-semibold hover:bg-destructive/90 transition-colors"

  return (
    <div className="bg-background py-8 pb-16">
      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          isUz={isUz}
          busy={uploadingAvatar}
          onCancel={() => setCropFile(null)}
          onSave={uploadCropped}
        />
      )}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header card */}
        <div className="rounded-2xl p-8 border border-border mb-6 relative overflow-hidden" style={{ background: '#090f1e' }}>
          <div className="absolute top-0 right-0 w-64 h-64 rounded-full blur-[80px] pointer-events-none" style={{ background: 'rgba(20,184,166,0.1)' }} />
          <div className="relative flex items-center gap-5">
            <div className="relative shrink-0">
              {(avatarPreview || user.avatar) ? (
                <img src={avatarPreview || user.avatar} alt={user.name} className="w-20 h-20 rounded-2xl object-cover border-2 border-primary/30" />
              ) : (
                <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-bold text-white bg-teal-600">
                  {initials}
                </div>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploadingAvatar}
                aria-label={pick(lang, 'Изменить аватар', 'Avatarni o\'zgartirish', 'Change avatar')}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full flex items-center justify-center border-2 border-[#090f1e] bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold truncate" style={{ color: '#e2e8f0' }}>{user.name}</h1>
              <p className="text-sm truncate" style={{ color: 'rgba(226,232,240,0.5)' }}>{user.email}</p>
              <span className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium px-2.5 py-1 rounded-full bg-primary/15 text-primary">
                <ShieldCheck className="w-3.5 h-3.5" />
                {roleLabels[user.role] ?? user.role}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-6">
          {/* Profile info */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-5 flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              {pick(lang, 'Личные данные', 'Shaxsiy ma\'lumotlar', 'Personal information')}
            </h2>
            <form className="space-y-4" onSubmit={handleSaveProfile}>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">{pick(lang, 'Полное имя', 'To\'liq ism', 'Full name')}</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input-base"
                    style={{ paddingLeft: '2.5rem' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="email"
                    value={user.email}
                    disabled
                    className="input-base opacity-60 cursor-not-allowed"
                    style={{ paddingLeft: '2.5rem' }}
                  />
                </div>
              </div>
              <button type="submit" disabled={saving} className={btnPrimary}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {pick(lang, 'Сохранить', 'Saqlash', 'Save')}
              </button>
            </form>
          </div>

          {/* Preferred currency */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-1.5 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary" />
              {pick(lang, 'Предпочитаемая валюта', 'Afzal ko\'rilgan valyuta', 'Preferred currency')}
            </h2>
            <p className="text-sm text-muted-foreground mb-4">
              {pick(lang, 'Цены будут показываться в этой валюте.', 'Narxlar shu valyutada ko\'rsatiladi.', 'Prices will be shown in this currency.')}
            </p>
            <div className="flex flex-wrap gap-2">
              {[{ c: 'UZS', l: pick(lang, 'Сум', 'So\'m', 'Sum') }, { c: 'RUB', l: '₽ Рубль' }, { c: 'USD', l: '$ Доллар' }].map(({ c, l }) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => { setCurrency(c); try { localStorage.setItem('sc_cur_v2', c) } catch {} ; toast.success(pick(lang, 'Валюта обновлена', 'Valyuta yangilandi', 'Currency updated')) }}
                  className={`px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all ${curr === c ? 'border-primary bg-primary/5 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* Change password */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-5 flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              {pick(lang, 'Смена пароля', 'Parolni o\'zgartirish', 'Change password')}
            </h2>
            {pwStep === 'idle' ? (
              <form onSubmit={handleRequestCode}>
                <p className="text-sm text-muted-foreground mb-4">
                  {pick(lang, 'Введите текущий пароль, затем мы отправим код подтверждения на ваш email.', 'Joriy parolni kiriting, keyin emailingizga tasdiqlash kodi yuboramiz.', 'Enter your current password, then we\'ll send a confirmation code to your email.')}
                </p>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-foreground mb-1.5">{pick(lang, 'Текущий пароль', 'Joriy parol', 'Current password')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      placeholder={pick(lang, 'Введите текущий пароль', 'Joriy parolni kiriting', 'Enter your current password')}
                      className="input-base"
                      style={{ paddingLeft: '2.5rem', paddingRight: '2.75rem' }}
                    />
                    <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={changingPw} className={btnOutline}>
                  {changingPw ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {pick(lang, 'Получить код подтверждения', 'Tasdiqlash kodini olish', 'Get confirmation code')}
                </button>
              </form>
            ) : (
              <form className="space-y-4" onSubmit={handleChangePassword}>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">{pick(lang, 'Код из email', 'Emaildan kod', 'Code from email')}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pwCode}
                    onChange={(e) => setPwCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="input-base text-center text-lg font-bold tracking-widest"
                  />
                </div>
                {[
                  { label: pick(lang, 'Новый пароль', 'Yangi parol', 'New password'), val: newPw, set: setNewPw },
                  { label: pick(lang, 'Подтвердите пароль', 'Parolni tasdiqlang', 'Confirm password'), val: confirmPw, set: setConfirmPw },
                ].map(({ label, val, set }) => (
                  <div key={label}>
                    <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={val}
                        onChange={(e) => set(e.target.value)}
                        placeholder={pick(lang, 'Минимум 8 символов', 'Kamida 8 belgi', 'At least 8 characters')}
                        className="input-base"
                        style={{ paddingLeft: '2.5rem', paddingRight: '2.75rem' }}
                      />
                      <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-3">
                  <button type="submit" disabled={changingPw} className={btnPrimary}>
                    {changingPw ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {pick(lang, 'Изменить пароль', 'Parolni o\'zgartirish', 'Change password')}
                  </button>
                  <button type="button" onClick={() => setPwStep('idle')} className={btnOutline}>{pick(lang, 'Отмена', 'Bekor qilish', 'Cancel')}</button>
                </div>
              </form>
            )}
          </div>

          {/* Connected accounts */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-5 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-primary" />
              {pick(lang, 'Подключённые аккаунты', 'Bog\'langan hisoblar', 'Connected accounts')}
            </h2>
            <p className="text-sm text-muted-foreground mb-4">
              {pick(lang,
                'Привяжите аккаунт соцсети для быстрого входа.',
                'Ijtimoiy tarmoqlar orqali tezda kirish uchun hisobni bog\'lang.',
                'Link a social account for quick sign-in.')}
            </p>

            {/* Google row */}
            <div className="flex items-center justify-between gap-3 py-3 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white border border-border flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#4285F4" aria-hidden="true">
                    <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/>
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Google</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {user.googleId
                      ? pick(lang, 'Подключён', 'Bog\'langan', 'Connected')
                      : pick(lang, 'Не подключён', 'Bog\'lanmagan', 'Not connected')}
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                {user.googleId ? (
                  <button onClick={handleUnlinkGoogle} disabled={linkingGoogle}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border border-border hover:bg-muted transition-colors disabled:opacity-60">
                    {linkingGoogle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlink className="w-3.5 h-3.5" />}
                    {pick(lang, 'Отвязать', 'Uzish', 'Unlink')}
                  </button>
                ) : (
                  <GoogleLogin
                    onSuccess={({ credential }) => handleLinkGoogle(credential)}
                    onError={() => toast.error(pick(lang, 'Ошибка Google', 'Google xatosi', 'Google error'))}
                    theme="outline"
                    size="medium"
                    shape="pill"
                    text="continue_with"
                    locale={lang}
                  />
                )}
              </div>
            </div>

            {/* Apple — coming soon */}
            <div className="flex items-center justify-between gap-3 py-3 border-b border-border opacity-60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-black flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Apple</p>
                  <p className="text-xs text-muted-foreground">{pick(lang, 'Скоро', 'Tez orada', 'Coming soon')}</p>
                </div>
              </div>
              <button disabled className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border border-border cursor-not-allowed">
                {pick(lang, 'Привязать', 'Bog\'lash', 'Link')}
              </button>
            </div>

            {/* Facebook — coming soon */}
            <div className="flex items-center justify-between gap-3 py-3 opacity-60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0866FF] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/>
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Facebook</p>
                  <p className="text-xs text-muted-foreground">{pick(lang, 'Скоро', 'Tez orada', 'Coming soon')}</p>
                </div>
              </div>
              <button disabled className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border border-border cursor-not-allowed">
                {pick(lang, 'Привязать', 'Bog\'lash', 'Link')}
              </button>
            </div>
          </div>

          {/* Subscription */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-5 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary" />
              {pick(lang, 'Подписка', 'Obuna', 'Subscription')}
            </h2>
            {subActive ? (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Crown className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground capitalize">{user.subscription.plan}</p>
                    <p className="text-xs text-muted-foreground">
                      {user.subscription.expiresAt
                        ? pick(lang,
                          `Действует до ${new Date(user.subscription.expiresAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}`,
                          `${new Date(user.subscription.expiresAt).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' })} gacha amal qiladi`,
                          `Valid until ${new Date(user.subscription.expiresAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`)
                        : pick(lang, 'Активна', 'Faol', 'Active')}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  {pick(lang, 'У вас активна подписка. Вы можете изменить тариф или продлить подписку.', 'Sizda faol obuna mavjud. Tarifni o\'zgartirish yoki obunani uzaytirish mumkin.', 'You have an active subscription. You can change your plan or renew it.')}
                </p>
                <Link to="/pricing" className={btnOutline}>
                  {pick(lang, 'Изменить тариф', 'Tarifni o\'zgartirish', 'Change plan')}
                </Link>
              </div>
            ) : subExpired ? (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-destructive" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-foreground capitalize">{user.subscription.plan}</p>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-destructive/10 text-destructive">
                        {pick(lang, 'Истёк', 'Muddati tugagan', 'Expired')}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {pick(lang,
                        `Истекла ${new Date(user.subscription.expiresAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}`,
                        `${new Date(user.subscription.expiresAt).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' })} da muddati tugagan`,
                        `Expired on ${new Date(user.subscription.expiresAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`)}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  {pick(lang, 'Ваша подписка истекла. Продлите подписку для восстановления доступа к полному функционалу.', 'Obunangiz muddati tugagan. To\'liq funksiyaga kirishni tiklash uchun obunani uzaytiring.', 'Your subscription has expired. Renew it to restore access to all features.')}
                </p>
                <Link to="/pricing" className={btnPrimary}>
                  {pick(lang, 'Продлить подписку', 'Obunani uzaytirish', 'Renew subscription')}
                </Link>
              </div>
            ) : (
              <div>
                <p className="text-sm text-muted-foreground mb-4">
                  {pick(lang, 'У вас нет активной подписки. Оформите подписку для доступа к полному функционалу.', 'Sizda faol obuna yo\'q. To\'liq funksiyaga kirish uchun obuna rasmiylashting.', 'You don\'t have an active subscription. Subscribe to access all features.')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  {pricingPlans.filter(pl => pl.tier !== 'free').map(pl => {
                    const price = (pl.prices && pl.prices[curr]) ?? pl.price ?? 0
                    const sym = curr === 'UZS' ? pick(lang, 'сум', "so'm", 'sum') : curInfo.symbol
                    const priceStr = curInfo.prefix
                      ? `${curInfo.prefix}${price.toLocaleString(curInfo.locale, { maximumFractionDigits: curInfo.decimals })}`
                      : `${price.toLocaleString(curInfo.locale, { maximumFractionDigits: curInfo.decimals })} ${sym}`
                    return (
                    <Link
                      key={pl.tier}
                      to={`/checkout/${pl.tier}`}
                      className="flex flex-col items-center gap-1 p-4 rounded-xl border border-border hover:border-primary/40 hover:bg-primary/5 transition-all"
                    >
                      <span className="text-sm font-semibold text-foreground">{t(pl.nameKey)}</span>
                      <span className="text-xs text-muted-foreground">{priceStr}/{pick(lang, 'мес', 'oy', 'mo')}</span>
                    </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Logout */}
          <div className="bg-card rounded-2xl border border-border p-6">
            <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <LogOut className="w-4 h-4 text-destructive" />
              {pick(lang, 'Выход из аккаунта', 'Hisobdan chiqish', 'Sign out')}
            </h2>
            <p className="text-sm text-muted-foreground mb-4">{pick(lang, 'Вы выйдете из системы на всех устройствах.', 'Barcha qurilmalarda tizimdan chiqasiz.', 'You will be signed out on all devices.')}</p>
            <button onClick={handleLogout} className={btnDestructive}>
              <LogOut className="w-4 h-4" />
              {pick(lang, 'Выйти', 'Chiqish', 'Sign out')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
