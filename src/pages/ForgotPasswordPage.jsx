import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import { Mail, Lock, ArrowRight, ArrowLeft, Loader2, Eye, EyeOff, CheckCircle2 } from 'lucide-react'

import { useI18n, pick } from '../i18n/index'
import { authApi } from '../lib/api'
import useDocumentMeta from '../utils/useDocumentMeta'
import toast from 'react-hot-toast'

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { lang } = useI18n()
  useDocumentMeta({
    title: pick(lang, 'Восстановление пароля', 'Parolni tiklash', 'Password recovery'),
    description: pick(lang, 'Введите email для восстановления пароля.', 'Parolingizni tiklash uchun emailingizni kiriting.', 'Enter your email to recover your password.'),
  })
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleEmail(e) {
    e.preventDefault()
    if (!email) { toast.error(pick(lang, 'Введите email', 'Emailni kiriting', 'Enter your email')); return }
    setLoading(true)
    try {
      await authApi.forgotPassword(email)
      toast.success(pick(lang, 'Код отправлен на email', 'Kod emailga yuborildi', 'Code sent to your email'))
      setStep('code')
    } catch (err) {
      toast.error(err?.response?.data?.message || (pick(lang, 'Ошибка', 'Xatolik', 'Error')))
    } finally {
      setLoading(false)
    }
  }

  async function handleCode(e) {
    e.preventDefault()
    if (!code) { toast.error(pick(lang, 'Введите код', 'Kodni kiriting', 'Enter the code')); return }
    setStep('password')
  }

  async function handlePassword(e) {
    e.preventDefault()
    if (!password) { toast.error(pick(lang, 'Введите пароль', 'Parolni kiriting', 'Enter a password')); return }
    if (password !== confirm) { toast.error(pick(lang, 'Пароли не совпадают', 'Parollar mos kelmaydi', 'Passwords do not match')); return }
    if (password.length < 8) { toast.error(pick(lang, 'Пароль должен быть не менее 8 символов', 'Parol kamida 8 ta belgidan iborat bo\'lishi kerak', 'Password must be at least 8 characters')); return }
    setLoading(true)
    try {
      await authApi.resetPassword(email, code, password)
      setStep('done')
      const navTimer = setTimeout(() => navigate('/login'), 3000)
      return () => clearTimeout(navTimer)
    } catch (err) {
      toast.error(err?.response?.data?.message || (pick(lang, 'Ошибка', 'Xatolik', 'Error')))
    } finally {
      setLoading(false)
    }
  }

  const steps = { email: 1, code: 2, password: 3, done: 3 }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-1 mb-6">
            <span className="text-2xl font-bold text-primary">in</span>
            <span className="text-2xl font-bold text-foreground">Library</span>
          </Link>

          {/* Steps indicator */}
          {step !== 'done' && (
            <div className="flex items-center justify-center gap-2 mt-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-all ${steps[step] >= n ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                    {n}
                  </div>
                  {n < 3 && <div className={`w-8 h-0.5 rounded transition-all ${steps[step] > n ? 'bg-primary' : 'bg-border'}`} />}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Step: Email */}
        {step === 'email' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Восстановление пароля', 'Parolni tiklash', 'Password recovery')}</h1>
              <p className="text-muted-foreground text-sm">{pick(lang, 'Введите email, привязанный к вашему аккаунту', 'Hisobingizga ulangan emailni kiriting', 'Enter the email linked to your account')}</p>
            </div>
            <form className="space-y-5" onSubmit={handleEmail}>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Email</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-11 pr-4 py-3 rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"
                    style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                  />
                </div>
              </div>
              <button type="submit" disabled={loading} className="w-full h-11 rounded-xl font-semibold flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>{pick(lang, 'Отправить код', 'Kodni yuborish', 'Send code')} <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>
          </div>
        )}

        {/* Step: Code */}
        {step === 'code' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Введите код', 'Kodni kiriting', 'Enter the code')}</h1>
              <p className="text-muted-foreground text-sm">
                {pick(lang, 'Код отправлен на ', 'Kod yuborildi: ', 'Code sent to ')}<span className="text-foreground font-medium">{email}</span>
              </p>
            </div>
            <form className="space-y-5" onSubmit={handleCode}>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">{pick(lang, 'Код подтверждения', 'Tasdiqlash kodi', 'Confirmation code')}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-4 py-3 rounded-xl text-center text-xl font-bold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all tracking-[0.4em]"
                  style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                />
              </div>
              <button type="submit" className="w-full h-11 rounded-xl font-semibold flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                {pick(lang, 'Далее', 'Keyingisi', 'Next')} <ArrowRight className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setStep('email')} className="w-full flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                <ArrowLeft className="w-4 h-4" /> {pick(lang, 'Назад', 'Orqaga', 'Back')}
              </button>
            </form>
          </div>
        )}

        {/* Step: New password */}
        {step === 'password' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Новый пароль', 'Yangi parol', 'New password')}</h1>
              <p className="text-muted-foreground text-sm">{pick(lang, 'Придумайте надёжный пароль', 'Ishonchli parol o\'ylab toping', 'Create a strong password')}</p>
            </div>
            <form className="space-y-5" onSubmit={handlePassword}>
              {[
                { label: pick(lang, 'Новый пароль', 'Yangi parol', 'New password'), val: password, set: setPassword },
                { label: pick(lang, 'Подтвердите пароль', 'Parolni tasdiqlang', 'Confirm password'), val: confirm, set: setConfirm },
              ].map(({ label, val, set }) => (
                <div key={label}>
                  <label className="block text-sm font-medium text-foreground mb-2">{label}</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={val}
                      onChange={(e) => set(e.target.value)}
                      placeholder={pick(lang, 'Минимум 8 символов', 'Kamida 8 belgi', 'At least 8 characters')}
                      className="w-full pl-11 pr-11 py-3 rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"
                      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                    />
                    <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}
              <button type="submit" disabled={loading} className="w-full h-11 rounded-xl font-semibold flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>{pick(lang, 'Сохранить пароль', 'Parolni saqlash', 'Save password')} <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>
          </div>
        )}

        {/* Step: Done */}
        {step === 'done' && (
          <div className="text-center">
            <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ background: 'rgba(20,184,166,0.12)' }}>
              <CheckCircle2 className="w-10 h-10 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Пароль изменён!', 'Parol o\'zgartirildi!', 'Password changed!')}</h1>
            <p className="text-muted-foreground text-sm">{pick(lang, 'Перенаправление на страницу входа...', 'Kirish sahifasiga yo\'naltirilmoqda...', 'Redirecting to the login page...')}</p>
          </div>
        )}

        {step !== 'done' && (
          <p className="text-center text-sm text-muted-foreground mt-6">
            {pick(lang, 'Вспомнили пароль? ', 'Parolingiz esga tushdimi? ', 'Remembered your password? ')}
            <Link to="/login" className="text-primary hover:underline">{pick(lang, 'Войти', 'Kirish', 'Log in')}</Link>
          </p>
        )}
      </div>
    </div>
  )
}
