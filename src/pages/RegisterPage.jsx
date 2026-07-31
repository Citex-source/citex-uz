import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2 } from 'lucide-react'
import { GoogleLogin } from '@react-oauth/google'

import AppleSignInButton from '../components/auth/AppleSignInButton'
import { useAuth } from '../context/AuthContext'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'
import toast from 'react-hot-toast'

export function RegisterPage() {
  const { register, loginByGoogle, loginByApple } = useAuth()
  const { lang } = useI18n()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [marketing, setMarketing] = useState(false)
  // OAuth-регистрация (Google/Apple): держим токен и показываем окно подтверждения согласия
  const [oauth, setOauth] = useState(null) // { provider: 'google'|'apple', token, appleUser? }
  const [oauthMarketing, setOauthMarketing] = useState(false)
  const [oauthBusy, setOauthBusy] = useState(false)

  async function confirmOAuth() {
    if (!oauth) return
    setOauthBusy(true)
    try {
      if (oauth.provider === 'apple') {
        await loginByApple(oauth.token, true, { marketingConsent: oauthMarketing, appleUser: oauth.appleUser })
      } else {
        await loginByGoogle(oauth.token, true, { marketingConsent: oauthMarketing })
      }
      toast.success(pick(lang, 'Аккаунт создан', 'Hisob yaratildi', 'Account created'))
      navigate('/')
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Ошибка регистрации', 'Ro\'yxatdan o\'tishda xatolik', 'Registration error'))
    } finally {
      setOauthBusy(false)
      setOauth(null)
    }
  }

  const provName = oauth?.provider === 'apple' ? 'Apple' : 'Google'

  useDocumentMeta({
    title: pick(lang, 'Регистрация', 'Ro\'yxatdan o\'tish', 'Sign Up'),
    description: pick(lang, 'Создайте новый аккаунт на платформе CiteX.', 'CiteX platformasida yangi hisob yarating.', 'Create a new account on the CiteX platform.'),
  })

  async function handleSubmit(e) {
    e.preventDefault()
    if (!firstName || !email || !password) { toast.error(pick(lang, 'Заполните обязательные поля', 'Majburiy maydonlarni to\'ldiring', 'Fill in the required fields')); return }
    if (password !== confirm) { toast.error(pick(lang, 'Пароли не совпадают', 'Parollar mos kelmaydi', 'Passwords do not match')); return }
    if (password.length < 8) { toast.error(pick(lang, 'Пароль должен быть не менее 8 символов', 'Parol kamida 8 ta belgidan iborat bo\'lishi kerak', 'Password must be at least 8 characters')); return }
    if (!agreed) { toast.error(pick(lang, 'Примите условия использования', 'Foydalanish shartlarini qabul qiling', 'Accept the terms of use')); return }

    setLoading(true)
    try {
      const name = `${firstName} ${lastName}`.trim()
      await register(name, email, password, { marketingConsent: marketing })
      toast.success(pick(lang, 'Аккаунт создан! Подтвердите email.', 'Hisob yaratildi! Emailni tasdiqlang.', 'Account created! Confirm your email.'))
      navigate(`/verify-email?email=${encodeURIComponent(email)}`)
    } catch (err) {
      const msg = err?.response?.data?.message || pick(lang, 'Ошибка регистрации', 'Ro\'yxatdan o\'tishda xatolik', 'Registration error')
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#e5e7eb] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-[820px] bg-card rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row">
        {/* Left — teal panel */}
        <div className="md:w-[45%] bg-primary p-8 md:p-10 flex flex-col items-center justify-center text-center text-white">
          <h2 className="text-2xl font-bold mb-3">{pick(lang, 'Добро пожаловать!', 'Xush kelibsiz!', 'Welcome!')}</h2>
          <p className="text-sm text-white/80 mb-8 leading-relaxed">
            {pick(lang, 'Уже есть аккаунт? Войдите, чтобы продолжить работу с платформой', 'Hisobingiz bormi? Davom etish uchun kiring', 'Already have an account? Log in to continue using the platform')}
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-white/40 text-sm font-semibold hover:bg-white/10 transition-colors"
          >
            {pick(lang, 'Войти', 'Kirish', 'Log in')}
            <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>

        {/* Right — form */}
        <div className="md:w-[55%] p-8 md:p-10">
          <h2 className="text-xl font-bold text-foreground text-center mb-1">
            {pick(lang, 'Создать новый аккаунт', 'Yangi hisob yaratish', 'Create a new account')}
          </h2>
          <p className="text-sm text-muted-foreground text-center mb-6">
            {pick(lang, 'Введите данные для регистрации', 'Ro\'yxatdan o\'tish uchun ma\'lumotlarni kiriting', 'Enter your details to register')}
          </p>

          {/* Google + Apple sign-up */}
          <div className="flex flex-col items-center gap-2.5 mb-4">
            <GoogleLogin
              onSuccess={({ credential }) => {
                if (!credential) {
                  toast.error(pick(lang, 'Google не вернул токен', 'Google javob bermadi', 'Google did not return a token'))
                  return
                }
                // Не регистрируем сразу — сперва окно подтверждения согласия
                setOauthMarketing(false)
                setOauth({ provider: 'google', token: credential })
              }}
              onError={() => toast.error(pick(lang, 'Ошибка Google', 'Google xatosi', 'Google error'))}
              theme="outline"
              size="medium"
              shape="pill"
              text="signup_with"
              locale={lang}
            />
            <AppleSignInButton
              label={pick(lang, 'Регистрация через Apple', 'Apple orqali ro‘yxatdan o‘tish', 'Sign up with Apple')}
              soonTitle={pick(lang, 'Скоро', 'Tez orada', 'Coming soon')}
              onToken={(idToken, appleUser) => { setOauthMarketing(false); setOauth({ provider: 'apple', token: idToken, appleUser }) }}
              onError={() => toast.error(pick(lang, 'Ошибка Apple', 'Apple xatosi', 'Apple error'))}
            />
          </div>

          <p className="text-xs text-muted-foreground text-center mb-5">{pick(lang, 'Или зарегистрируйтесь через email', 'Yoki email orqali ro\'yxatdan o\'ting', 'Or register with email')}</p>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={firstName}
                onChange={e => setFirstName(e.target.value)}
                placeholder={pick(lang, 'Имя *', 'Ism *', 'First name *')}
                aria-label={pick(lang, 'Имя', 'Ism', 'First name')}
                autoComplete="given-name"
                className="w-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground border-b border-border bg-transparent focus:outline-none focus:border-primary transition-colors"
              />
              <input
                type="text"
                value={lastName}
                onChange={e => setLastName(e.target.value)}
                placeholder={pick(lang, 'Фамилия', 'Familiya', 'Last name')}
                aria-label={pick(lang, 'Фамилия', 'Familiya', 'Last name')}
                autoComplete="family-name"
                className="w-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground border-b border-border bg-transparent focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder={pick(lang, 'Email * (Обязательно)', 'Email * (Majburiy)', 'Email * (Required)')}
              aria-label="Email"
              autoComplete="email"
              className="w-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground border-b border-border bg-transparent focus:outline-none focus:border-primary transition-colors"
            />

            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={pick(lang, 'Пароль * (Минимум 8 символов)', 'Parol * (Kamida 8 belgi)', 'Password * (Minimum 8 characters)')}
              aria-label={pick(lang, 'Пароль', 'Parol', 'Password')}
              autoComplete="new-password"
              className="w-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground border-b border-border bg-transparent focus:outline-none focus:border-primary transition-colors"
            />

            <input
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder={pick(lang, 'Подтвердите пароль *', 'Parolni tasdiqlang *', 'Confirm password *')}
              aria-label={pick(lang, 'Подтвердите пароль', 'Parolni tasdiqlang', 'Confirm password')}
              autoComplete="new-password"
              className="w-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground border-b border-border bg-transparent focus:outline-none focus:border-primary transition-colors"
            />

            {/* Обязательное согласие: ознакомление с документами + согласие на обработку и
                трансграничную передачу ПД (Согласие §6.1). Чекбокс заранее НЕ отмечен. */}
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={e => setAgreed(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-primary shrink-0"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                {pick(lang, (
                  <>
                    Я ознакомлен(а) с{' '}
                    <Link to="/terms" target="_blank" className="text-primary hover:underline">Пользовательским соглашением</Link>
                    {' '}и{' '}
                    <Link to="/privacy" target="_blank" className="text-primary hover:underline">Политикой конфиденциальности</Link>
                    {' '}и даю{' '}
                    <Link to="/consent" target="_blank" className="text-primary hover:underline">согласие на обработку и трансграничную передачу моих персональных данных</Link>
                    {' '}для работы CiteX
                  </>
                ), (
                  <>
                    Men{' '}
                    <Link to="/terms" target="_blank" className="text-primary hover:underline">Foydalanuvchi kelishuvi</Link>
                    {' '}va{' '}
                    <Link to="/privacy" target="_blank" className="text-primary hover:underline">Maxfiylik siyosati</Link>
                    {' '}bilan tanishdim hamda CiteX ishlashi uchun{' '}
                    <Link to="/consent" target="_blank" className="text-primary hover:underline">shaxsiy maʼlumotlarimni qayta ishlash va transchegaraviy uzatishga rozilik</Link>
                    {' '}beraman
                  </>
                ), (
                  <>
                    I have read the{' '}
                    <Link to="/terms" target="_blank" className="text-primary hover:underline">Terms of Service</Link>
                    {' '}and{' '}
                    <Link to="/privacy" target="_blank" className="text-primary hover:underline">Privacy Policy</Link>
                    {' '}and{' '}
                    <Link to="/consent" target="_blank" className="text-primary hover:underline">consent to the processing and cross-border transfer of my personal data</Link>
                    {' '}for the operation of CiteX
                  </>
                ))}
              </span>
            </label>

            {/* Необязательное согласие на маркетинговую рассылку — отдельной отметкой (Согласие §6.2) */}
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={marketing}
                onChange={e => setMarketing(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-primary shrink-0"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                {pick(lang, 'Я согласен(на) получать новости и маркетинговые сообщения CiteX (необязательно)', 'CiteX yangiliklari va marketing xabarlarini olishga roziman (ixtiyoriy)', 'I agree to receive news and marketing messages from CiteX (optional)')}
              </span>
            </label>

            <button
              type="submit"
              disabled={loading || !agreed}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-full text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {pick(lang, 'Зарегистрироваться', 'Ro\'yxatdan o\'tish', 'Register')}
                  <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Окно подтверждения согласия при регистрации через Google/Apple (Согласие §6.1) */}
      {oauth && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-card rounded-2xl shadow-xl p-6">
            <h3 className="text-lg font-bold text-foreground mb-2">
              {pick(lang, 'Подтверждение согласия', 'Rozilikni tasdiqlash', 'Confirm your consent')}
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              {pick(lang, (
                <>
                  Продолжая регистрацию через {provName}, я подтверждаю, что ознакомлен(а) с{' '}
                  <Link to="/terms" target="_blank" className="text-primary hover:underline">Пользовательским соглашением</Link>,{' '}
                  <Link to="/privacy" target="_blank" className="text-primary hover:underline">Политикой конфиденциальности</Link>
                  {' '}и даю{' '}
                  <Link to="/consent" target="_blank" className="text-primary hover:underline">согласие на обработку и трансграничную передачу моих персональных данных</Link>
                  {' '}для работы CiteX.
                </>
              ), (
                <>
                  {provName} orqali ro‘yxatdan o‘tishni davom ettirar ekanman,{' '}
                  <Link to="/terms" target="_blank" className="text-primary hover:underline">Foydalanuvchi kelishuvi</Link>,{' '}
                  <Link to="/privacy" target="_blank" className="text-primary hover:underline">Maxfiylik siyosati</Link>
                  {' '}bilan tanishganimni tasdiqlayman hamda CiteX ishlashi uchun{' '}
                  <Link to="/consent" target="_blank" className="text-primary hover:underline">shaxsiy maʼlumotlarimni qayta ishlash va transchegaraviy uzatishga rozilik</Link>
                  {' '}beraman.
                </>
              ), (
                <>
                  By continuing registration with {provName}, I confirm that I have read the{' '}
                  <Link to="/terms" target="_blank" className="text-primary hover:underline">Terms of Service</Link>,{' '}
                  <Link to="/privacy" target="_blank" className="text-primary hover:underline">Privacy Policy</Link>
                  {' '}and{' '}
                  <Link to="/consent" target="_blank" className="text-primary hover:underline">consent to the processing and cross-border transfer of my personal data</Link>
                  {' '}for the operation of CiteX.
                </>
              ))}
            </p>

            <label className="flex items-start gap-2 cursor-pointer mb-5">
              <input
                type="checkbox"
                checked={oauthMarketing}
                onChange={e => setOauthMarketing(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-primary shrink-0"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                {pick(lang, 'Я согласен(на) получать новости и маркетинговые сообщения CiteX (необязательно)', 'CiteX yangiliklari va marketing xabarlarini olishga roziman (ixtiyoriy)', 'I agree to receive news and marketing messages from CiteX (optional)')}
              </span>
            </label>

            <div className="flex gap-2">
              <button
                onClick={confirmOAuth}
                disabled={oauthBusy}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-full text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {oauthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : pick(lang, 'Принимаю и продолжить', 'Qabul qilaman va davom etaman', 'Accept and continue')}
              </button>
              <button
                onClick={() => setOauth(null)}
                disabled={oauthBusy}
                className="px-4 py-2.5 rounded-full border border-border text-foreground text-sm font-semibold hover:bg-muted transition-colors disabled:opacity-50"
              >
                {pick(lang, 'Отмена', 'Bekor qilish', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
