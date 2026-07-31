import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import { GoogleLogin } from '@react-oauth/google'

import AppleSignInButton from '../components/auth/AppleSignInButton'
import { useAuth } from '../context/AuthContext'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'
import toast from 'react-hot-toast'

export function LoginPage() {
  const { login, loginByGoogle, loginByApple } = useAuth()
  const { lang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/'
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [errors, setErrors] = useState({})

  useDocumentMeta({
    title: pick(lang, 'Вход', 'Kirish', 'Login'),
    description: pick(lang, 'Войдите в свой аккаунт CiteX.', 'CiteX hisobingizga kiring.', 'Sign in to your CiteX account.'),
  })

  async function handleSubmit(e) {
    e.preventDefault()
    const newErrors = {}
    if (!email) newErrors.email = pick(lang, 'Обязательное поле', 'Majburiy maydon', 'Required field')
    if (!password) newErrors.password = pick(lang, 'Обязательное поле', 'Majburiy maydon', 'Required field')
    if (Object.keys(newErrors).length) { setErrors(newErrors); return }
    setLoading(true)
    try {
      await login(email, password, rememberMe)
      toast.success(pick(lang, 'Вход выполнен', 'Kirish amalga oshirildi', 'Signed in successfully'))
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const msg = err?.response?.data?.message || pick(lang, 'Неверный email или пароль', 'Noto\'g\'ri email yoki parol', 'Invalid email or password')
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="w-full max-w-4xl rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row">

        {/* LEFT HALF — Login Form */}
        <div className="w-full md:w-1/2 bg-white px-8 py-10 md:px-10 md:py-12 flex flex-col justify-center">
          <h2 className="text-center text-lg font-bold text-gray-800 mb-8">
            {pick(lang, 'Войти в аккаунт', 'Hisobga kirish', 'Sign in to your account')}
          </h2>

          {/* Google + Apple sign-in */}
          <div className="flex flex-col items-center gap-2.5 mb-4">
            <GoogleLogin
              onSuccess={async ({ credential }) => {
                if (!credential) {
                  toast.error(pick(lang, 'Google не вернул токен', 'Google javob bermadi', 'Google did not return a token'))
                  return
                }
                try {
                  await loginByGoogle(credential, rememberMe)
                  toast.success(pick(lang, 'Вход выполнен', 'Kirish amalga oshirildi', 'Signed in successfully'))
                  navigate(redirectTo, { replace: true })
                } catch (err) {
                  const msg = err?.response?.data?.message || pick(lang, 'Ошибка входа через Google', 'Google orqali kirish xatosi', 'Google sign-in error')
                  toast.error(msg)
                }
              }}
              onError={() => toast.error(pick(lang, 'Ошибка Google', 'Google xatosi', 'Google error'))}
              theme="outline"
              size="medium"
              shape="pill"
              text="signin_with"
              locale={lang}
            />
            <AppleSignInButton
              label={pick(lang, 'Войти через Apple', 'Apple orqali kirish', 'Sign in with Apple')}
              soonTitle={pick(lang, 'Скоро', 'Tez orada', 'Coming soon')}
              onToken={async (idToken, appleUser) => {
                try {
                  await loginByApple(idToken, rememberMe, { appleUser })
                  toast.success(pick(lang, 'Вход выполнен', 'Kirish amalga oshirildi', 'Signed in successfully'))
                  navigate(redirectTo, { replace: true })
                } catch (err) {
                  toast.error(err?.response?.data?.message || pick(lang, 'Ошибка входа через Apple', 'Apple orqali kirish xatosi', 'Apple sign-in error'))
                }
              }}
              onError={() => toast.error(pick(lang, 'Ошибка Apple', 'Apple xatosi', 'Apple error'))}
            />
          </div>

          <p className="text-center text-sm text-gray-400 mb-6">{pick(lang, 'Или войдите через email', 'Yoki email orqali kiring', 'Or sign in with email')}</p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrors(p => ({ ...p, email: '' })) }}
                placeholder="Email"
                aria-label="Email"
                autoComplete="email"
                className={`w-full border-b bg-transparent py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none transition-colors ${errors.email ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-teal-500'}`}
              />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
            </div>

            {/* Password */}
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setErrors(p => ({ ...p, password: '' })) }}
                placeholder={pick(lang, 'Пароль', 'Parol', 'Password')}
                aria-label={pick(lang, 'Пароль', 'Parol', 'Password')}
                autoComplete="current-password"
                className={`w-full border-b bg-transparent py-2 pr-8 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none transition-colors ${errors.password ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-teal-500'}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                aria-label={showPassword ? pick(lang, 'Скрыть пароль', 'Parolni yashirish', 'Hide password') : pick(lang, 'Показать пароль', 'Parolni ko\'rsatish', 'Show password')}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
            </div>

            {/* Remember me + Forgot password */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-teal-500"
                />
                <span className="text-xs text-gray-500">{pick(lang, 'Запомнить меня', 'Meni eslab qolish', 'Remember me')}</span>
              </label>
              <Link to="/forgot-password" className="text-xs text-gray-400 hover:text-teal-600 transition-colors">
                {pick(lang, 'Забыли пароль?', 'Parolni unutdingizmi?', 'Forgot password?')}
              </Link>
            </div>

            {/* Submit button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {pick(lang, 'Войти в систему', 'Tizimga kirish', 'Sign in')}
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                    <ArrowRight className="w-3.5 h-3.5 text-teal-500" />
                  </span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT HALF — Registration CTA */}
        <div className="w-full md:w-1/2 bg-teal-500 px-8 py-10 md:px-10 md:py-12 flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-bold text-white mb-4">
            {pick(lang, 'Создать новый аккаунт', 'Yangi hisob yaratish', 'Create a new account')}
          </h2>
          <p className="text-sm text-white/70 mb-8 max-w-xs">
            {pick(lang, 'Введите свои личные данные и начните путешествие с нами', 'Shaxsiy ma\'lumotlaringizni kiriting', 'Enter your personal details and start your journey with us')}
          </p>
          <Link
            to="/register"
            className="inline-flex items-center gap-3 px-8 h-11 rounded-full border border-white text-white font-semibold text-sm hover:bg-white/10 transition-colors"
          >
            {pick(lang, 'Регистрация', 'Ro\'yxatdan o\'tish', 'Sign up')}
            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
              <ArrowRight className="w-3.5 h-3.5 text-teal-500" />
            </span>
          </Link>
        </div>

      </div>
    </div>
  )
}
