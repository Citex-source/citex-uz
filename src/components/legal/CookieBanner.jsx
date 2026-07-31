import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cookie } from 'lucide-react'
import { useI18n } from '../../i18n/index'
import { getConsent, saveConsent, onOpenCookieSettings, DEFAULT_CATEGORIES } from '../../utils/cookieConsent'

const T = {
  ru: {
    title: 'Мы используем файлы cookie',
    body: 'Строго необходимые cookie обеспечивают работу сайта и применяются всегда. Остальные категории — только с вашего согласия.',
    policy: 'Политика cookie',
    acceptAll: 'Принять все',
    rejectAll: 'Отклонить все',
    customize: 'Настроить',
    save: 'Сохранить выбор',
    cats: { necessary: 'Строго необходимые', functional: 'Функциональные', analytics: 'Аналитические', marketing: 'Маркетинговые' },
    always: 'всегда включены',
  },
  uz: {
    title: 'Biz cookie-fayllardan foydalanamiz',
    body: "Qat'iy zarur cookie-fayllar saytning ishlashini ta'minlaydi va doimo qo'llaniladi. Qolgan toifalar — faqat sizning roziligingiz bilan.",
    policy: 'Cookie siyosati',
    acceptAll: 'Barchasini qabul qilish',
    rejectAll: 'Barchasini rad etish',
    customize: 'Sozlash',
    save: 'Tanlovni saqlash',
    cats: { necessary: "Qat'iy zarur", functional: 'Funksional', analytics: 'Tahliliy', marketing: 'Marketing' },
    always: 'doimo yoqilgan',
  },
  en: {
    title: 'We use cookies',
    body: 'Strictly necessary cookies keep the site working and are always on. Other categories are used only with your consent.',
    policy: 'Cookie Policy',
    acceptAll: 'Accept all',
    rejectAll: 'Reject all',
    customize: 'Customize',
    save: 'Save choice',
    cats: { necessary: 'Strictly necessary', functional: 'Functional', analytics: 'Analytics', marketing: 'Marketing' },
    always: 'always on',
  },
}

const OPTIONAL = ['functional', 'analytics', 'marketing']

export default function CookieBanner() {
  const { lang } = useI18n()
  const t = T[lang === 'uz' ? 'uz' : lang === 'en' ? 'en' : 'ru']
  const [visible, setVisible] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  const [cats, setCats] = useState(DEFAULT_CATEGORIES)

  useEffect(() => {
    if (!getConsent()) setVisible(true)
    const off = onOpenCookieSettings(() => {
      const cur = getConsent()
      if (cur?.categories) setCats({ ...DEFAULT_CATEGORIES, ...cur.categories })
      setCustomizing(true)
      setVisible(true)
    })
    return off
  }, [])

  if (!visible) return null

  const commit = (categories) => { saveConsent(categories); setVisible(false); setCustomizing(false) }

  const btn = 'flex-1 px-4 py-2 rounded-full text-sm font-semibold transition-colors'

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4" role="dialog" aria-label={t.title}>
      <div className="max-w-3xl mx-auto bg-card border border-border rounded-2xl shadow-xl p-5">
        <div className="flex items-start gap-3 mb-3">
          <Cookie className="w-6 h-6 text-primary shrink-0 mt-0.5" />
          <div>
            <h2 className="font-semibold text-foreground">{t.title}</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {t.body}{' '}
              <Link to="/cookie-policy" className="text-primary hover:underline">{t.policy}</Link>
            </p>
          </div>
        </div>

        {customizing && (
          <div className="space-y-2 mb-4 border-y border-border py-3">
            <label className="flex items-center justify-between gap-3 opacity-70">
              <span className="text-sm text-foreground">{t.cats.necessary}</span>
              <span className="text-xs text-muted-foreground">{t.always}</span>
            </label>
            {OPTIONAL.map(key => (
              <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-foreground">{t.cats[key]}</span>
                <input
                  type="checkbox"
                  checked={!!cats[key]}
                  onChange={e => setCats(c => ({ ...c, [key]: e.target.checked }))}
                  className="w-4 h-4 rounded accent-primary"
                />
              </label>
            ))}
          </div>
        )}

        {/* Кнопки «Принять» и «Отклонить» равнозначны по размеру и виду (§3.2, без dark-pattern) */}
        <div className="flex flex-col sm:flex-row gap-2">
          {customizing ? (
            <button onClick={() => commit(cats)} className={`${btn} bg-primary text-white hover:bg-primary/90`}>{t.save}</button>
          ) : (
            <>
              <button onClick={() => commit({ functional: true, analytics: true, marketing: true })} className={`${btn} bg-primary text-white hover:bg-primary/90`}>{t.acceptAll}</button>
              <button onClick={() => commit({ functional: false, analytics: false, marketing: false })} className={`${btn} bg-muted text-foreground hover:bg-border`}>{t.rejectAll}</button>
              <button onClick={() => setCustomizing(true)} className={`${btn} border border-border text-foreground hover:bg-muted`}>{t.customize}</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
