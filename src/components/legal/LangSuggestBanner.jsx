import { useEffect, useState } from 'react'
import { Globe, X } from 'lucide-react'
import { api } from '../../lib/api'
import { useI18n, LANGS } from '../../i18n/index'

const DISMISS_KEY = 'langSuggestDismissed'
const LANG_NAMES = { ru: 'Русский', uz: 'Oʻzbekcha', en: 'English' }
// Текст предложения — на предлагаемом языке (его прочитает целевой пользователь).
const MSG = {
  ru: (n) => `Сайт доступен на языке ${n}.`,
  uz: (n) => `Sayt ${n} tilida ham mavjud.`,
  en: (n) => `This site is available in ${n}.`,
}
const SWITCH = { ru: 'Переключить', uz: 'Oʻtkazish', en: 'Switch' }
const LATER = { ru: 'Не сейчас', uz: 'Hozir emas', en: 'Not now' }

export default function LangSuggestBanner() {
  const { lang, setLang } = useI18n()
  const [suggest, setSuggest] = useState(null) // предлагаемый код языка

  useEffect(() => {
    // Не предлагаем, если пользователь уже выбрал язык явно или отклонил подсказку.
    if (localStorage.getItem('lang') || localStorage.getItem(DISMISS_KEY)) return
    api.get('/geo')
      .then(({ data }) => {
        const l = data?.lang
        if (l && LANGS.includes(l) && l !== lang) setSuggest(l)
      })
      .catch(() => {})
  }, [])

  if (!suggest) return null

  const dismiss = () => { localStorage.setItem(DISMISS_KEY, '1'); setSuggest(null) }
  const accept = () => { setLang(suggest); setSuggest(null) }

  return (
    <div className="fixed top-20 inset-x-0 z-[55] flex justify-center px-3 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-3 bg-card border border-border rounded-full shadow-lg pl-4 pr-2 py-2 max-w-[92vw]">
        <Globe className="w-4 h-4 text-primary shrink-0" />
        <span className="text-sm text-foreground truncate">{MSG[suggest](LANG_NAMES[suggest])}</span>
        <button
          onClick={accept}
          className="shrink-0 px-3 py-1.5 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition-colors"
        >
          {SWITCH[suggest]} → {LANG_NAMES[suggest]}
        </button>
        <button
          onClick={dismiss}
          className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
          title={LATER[suggest]}
          aria-label={LATER[suggest]}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
