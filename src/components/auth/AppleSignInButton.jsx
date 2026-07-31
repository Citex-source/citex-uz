import { useEffect, useState } from 'react'

// Официальный логотип Apple (брендовый марк), белый на чёрной кнопке.
function AppleLogo({ className = 'h-4 w-auto' }) {
  return (
    <svg viewBox="0 0 384 512" className={className} fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C61.5 141.2 12 184.9 12 273.5c0 26.2 4.8 53.3 14.4 81.2 12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/>
    </svg>
  )
}

// Service ID (web) из Apple Developer + Return URL, настроенный там же.
const APPLE_CLIENT_ID = import.meta.env.VITE_APPLE_CLIENT_ID
const APPLE_REDIRECT = import.meta.env.VITE_APPLE_REDIRECT

let sdkPromise = null
function loadAppleSdk() {
  if (typeof window !== 'undefined' && window.AppleID) return Promise.resolve()
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js'
    s.async = true
    s.onload = resolve
    s.onerror = reject
    document.head.appendChild(s)
  })
  return sdkPromise
}

// onToken(idToken, appleUser) — appleUser (имя) приходит только при первой авторизации.
export default function AppleSignInButton({ onToken, onError, label = 'Continue with Apple', soonTitle = 'Скоро' }) {
  const [ready, setReady] = useState(false)
  const configured = !!APPLE_CLIENT_ID

  useEffect(() => {
    if (!configured) return
    let cancelled = false
    loadAppleSdk()
      .then(() => {
        if (cancelled || !window.AppleID) return
        window.AppleID.auth.init({
          clientId: APPLE_CLIENT_ID,
          scope: 'name email',
          redirectURI: APPLE_REDIRECT,
          usePopup: true,
        })
        setReady(true)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [configured])

  // Пока Service ID не задан (Apple Developer не настроен) — кнопка видна, но неактивна.
  if (!configured) {
    return (
      <button
        type="button"
        disabled
        title={soonTitle}
        className="inline-flex items-center justify-center gap-2 px-5 h-[38px] rounded-full bg-black/40 text-white text-sm font-medium cursor-not-allowed opacity-60"
      >
        <AppleLogo className="h-4 w-auto -mt-0.5" />
        {label}
      </button>
    )
  }

  const handleClick = async () => {
    try {
      const data = await window.AppleID.auth.signIn()
      const idToken = data?.authorization?.id_token
      if (idToken) onToken(idToken, data?.user)
    } catch (e) {
      // Отмена пользователем — не шумим; прочие ошибки прокидываем.
      if (e?.error && e.error !== 'popup_closed_by_user' && e.error !== 'user_cancelled_authorize') onError?.(e)
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!ready}
      className="inline-flex items-center justify-center gap-2 px-5 h-[38px] rounded-full bg-black text-white text-sm font-medium hover:bg-black/85 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <AppleLogo className="h-4 w-auto -mt-0.5" />
      {label}
    </button>
  )
}
