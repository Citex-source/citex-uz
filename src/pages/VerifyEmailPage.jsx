import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Mail, ArrowRight, RotateCcw, CheckCircle2, Loader2 } from 'lucide-react'

import { useI18n, pick } from '../i18n/index'
import { authApi } from '../lib/api'
import { BRAND } from '../config/brand'
import useDocumentMeta from '../utils/useDocumentMeta'
import toast from 'react-hot-toast'

const RESEND_SECONDS = 60
const remainingFrom = (until) => Math.max(0, Math.ceil((until - Date.now()) / 1000))

export function VerifyEmailPage({ email: emailProp }) {
  const navigate = useNavigate()
  const { lang } = useI18n()
  useDocumentMeta({
    title: pick(lang, 'Подтверждение email', 'Emailni tasdiqlash', 'Email verification'),
    description: pick(lang, 'Введите код, отправленный на ваш email.', 'Emailingizga yuborilgan kodni kiriting.', 'Enter the code sent to your email.'),
  })
  const [searchParams] = useSearchParams()
  const email = emailProp || searchParams.get('email') || ''
  const [code, setCode] = useState(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [verified, setVerified] = useState(false)
  const inputRefs = useRef([])

  // Таймер повторной отправки привязан к абсолютному дедлайну в localStorage,
  // а не к локальному счётчику — переживает F5 и фон-вкладку (пересчёт от Date.now()).
  const deadlineKey = email ? `citex:verifyResendUntil:${email.toLowerCase()}` : ''
  const [deadline, setDeadline] = useState(() => {
    if (typeof window === 'undefined' || !deadlineKey) return Date.now() + RESEND_SECONDS * 1000
    const stored = Number(localStorage.getItem(deadlineKey) || 0)
    if (stored && stored > Date.now()) return stored
    const until = Date.now() + RESEND_SECONDS * 1000
    localStorage.setItem(deadlineKey, String(until))
    return until
  })
  const [countdown, setCountdown] = useState(() => remainingFrom(deadline))

  useEffect(() => {
    const tick = () => setCountdown(remainingFrom(deadline))
    tick()
    const id = setInterval(tick, 1000)
    const onVisible = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [deadline])

  function handleDigit(index, value) {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...code]
    next[index] = digit
    setCode(next)
    if (digit && index < 5) inputRefs.current[index + 1]?.focus()
  }

  function handleKeyDown(index, e) {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  async function handleVerify() {
    const fullCode = code.join('')
    if (fullCode.length < 6) { toast.error(pick(lang, 'Введите полный код', 'To\'liq kodni kiriting', 'Enter the full code')); return }
    setLoading(true)
    try {
      await authApi.verifyEmail(email, fullCode)
      setVerified(true)
      toast.success(pick(lang, 'Email подтверждён!', 'Email tasdiqlandi!', 'Email verified!'))
      setTimeout(() => navigate('/login'), 2000)
    } catch (err) {
      toast.error(err?.response?.data?.message || pick(lang, 'Неверный код', 'Noto\'g\'ri kod', 'Invalid code'))
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    setResending(true)
    try {
      await authApi.resendCode(email)
      const until = Date.now() + RESEND_SECONDS * 1000
      if (deadlineKey) localStorage.setItem(deadlineKey, String(until))
      setDeadline(until)
      toast.success(pick(lang, 'Код отправлен повторно', 'Kod qayta yuborildi', 'Code resent'))
    } catch {
      toast.error(pick(lang, 'Не удалось отправить код', 'Kodni yuborib bo\'lmadi', 'Failed to send code'))
    } finally {
      setResending(false)
    }
  }

  if (verified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center max-w-sm">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ background: 'rgba(20,184,166,0.12)' }}>
            <CheckCircle2 className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Email подтверждён!', 'Email tasdiqlandi!', 'Email verified!')}</h1>
          <p className="text-muted-foreground text-sm">{pick(lang, 'Перенаправление на страницу входа...', 'Kirish sahifasiga yo\'naltirilmoqda...', 'Redirecting to the login page...')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-1 mb-8">
            <span className="text-2xl font-bold text-foreground">{BRAND.name}</span>
          </Link>

          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6" style={{ background: 'rgba(20,184,166,0.12)' }}>
            <Mail className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Подтвердите email', 'Emailni tasdiqlang', 'Verify your email')}</h1>
          <p className="text-muted-foreground text-sm">
            {pick(lang, 'Мы отправили 6-значный код на', '6 raqamli kod yuborildi', 'We sent a 6-digit code to')}<br />
            <span className="text-foreground font-medium">{email}</span>
          </p>
        </div>

        {/* Code input */}
        <div className="flex gap-3 justify-center mb-6">
          {code.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigit(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className="w-12 h-14 text-center text-xl font-bold rounded-xl text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-primary/40"
              style={{ background: 'var(--card)', border: `1px solid ${digit ? 'var(--primary)' : 'var(--border)'}` }}
            />
          ))}
        </div>

        <button
          onClick={handleVerify}
          disabled={loading || code.join('').length < 6}
          className="w-full h-11 font-semibold rounded-xl flex items-center justify-center gap-2 mb-4 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>{pick(lang, 'Подтвердить', 'Tasdiqlash', 'Confirm')} <ArrowRight className="w-4 h-4" /></>}
        </button>

        <div className="text-center">
          {countdown > 0 ? (
            <p className="text-sm text-muted-foreground">
              {pick(lang, 'Отправить повторно через ', 'Qayta yuborish ', 'Resend in ')}<span className="text-foreground font-medium">{countdown}{pick(lang, 'с', 's dan keyin', 's')}</span>
            </p>
          ) : (
            <button
              onClick={handleResend}
              disabled={resending}
              className="text-sm text-primary hover:underline flex items-center gap-1.5 mx-auto"
            >
              {resending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              {pick(lang, 'Отправить код повторно', 'Kodni qayta yuborish', 'Resend code')}
            </button>
          )}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-6">
          <Link to="/login" className="text-primary hover:underline">{pick(lang, 'Вернуться к входу', 'Kirishga qaytish', 'Back to login')}</Link>
        </p>
      </div>
    </div>
  )
}
