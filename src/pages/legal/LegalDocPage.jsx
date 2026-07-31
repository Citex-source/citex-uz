import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, FileText, Shield, FileCheck2, Cookie } from 'lucide-react'
import { useI18n } from '../../i18n/index'
import useDocumentMeta from '../../utils/useDocumentMeta'

// Официальные тексты (RU/UZ/EN), импортируются как есть — правки только в этих файлах.
import termsRu from '../../content/legal/terms.ru.txt?raw'
import termsUz from '../../content/legal/terms.uz.txt?raw'
import termsEn from '../../content/legal/terms.en.txt?raw'
import privacyRu from '../../content/legal/privacy.ru.txt?raw'
import privacyUz from '../../content/legal/privacy.uz.txt?raw'
import privacyEn from '../../content/legal/privacy.en.txt?raw'
import consentRu from '../../content/legal/consent.ru.txt?raw'
import consentUz from '../../content/legal/consent.uz.txt?raw'
import consentEn from '../../content/legal/consent.en.txt?raw'
import cookieRu from '../../content/legal/cookie.ru.txt?raw'
import cookieUz from '../../content/legal/cookie.uz.txt?raw'
import cookieEn from '../../content/legal/cookie.en.txt?raw'

const DOCS = {
  terms:   { ru: termsRu,   uz: termsUz,   en: termsEn,   icon: FileText },
  privacy: { ru: privacyRu, uz: privacyUz, en: privacyEn, icon: Shield },
  consent: { ru: consentRu, uz: consentUz, en: consentEn, icon: FileCheck2 },
  cookie:  { ru: cookieRu,  uz: cookieUz,  en: cookieEn,  icon: Cookie },
}

const TITLES = {
  terms:   { ru: 'Пользовательское соглашение', uz: 'Foydalanuvchi kelishuvi', en: 'User Agreement' },
  privacy: { ru: 'Политика конфиденциальности', uz: 'Maxfiylik siyosati', en: 'Privacy Policy' },
  consent: { ru: 'Согласие на обработку персональных данных', uz: 'Shaxsiy maʼlumotlarni qayta ishlashga rozilik', en: 'Consent to Personal Data Processing' },
  cookie:  { ru: 'Политика использования cookie', uz: 'Cookie fayllari siyosati', en: 'Cookie Policy' },
}

const LANGS = [{ code: 'ru', label: 'RU' }, { code: 'uz', label: 'UZ' }, { code: 'en', label: 'EN' }]
const BACK = { ru: 'На главную', uz: 'Bosh sahifa', en: 'Home' }
const EDITION = { ru: 'Редакция от 21.07.2026', uz: '21.07.2026 dagi tahrir', en: 'Version of 21 July 2026' }
const OPERATOR_LABEL = { ru: 'Реквизиты оператора', uz: 'Operator rekvizitlari', en: 'Operator details' }

const REQ_RE = /(РЕКВИЗИТЫ ОПЕРАТОРА|OPERATOR DETAILS|OPERATOR REKVIZITLARI)/i

function isHeading(line) {
  if (!/[A-Za-zА-Яа-яЁёʻ]/.test(line)) return false
  const hasLower = /[a-zа-яёўқғҳ]/.test(line)
  return !hasLower && line.length <= 90
}

function parse(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
  // Убираем ведущую титульную строку (капсом, без номера) — заголовок рисуем сами.
  if (lines.length && isHeading(lines[0]) && !/^\d/.test(lines[0])) lines.shift()
  const blocks = []
  const reqLines = []
  let reqMode = false
  for (const line of lines) {
    if (REQ_RE.test(line) && isHeading(line)) { reqMode = true; continue }
    if (reqMode) { reqLines.push(line); continue }
    if (isHeading(line)) { blocks.push({ type: 'h', text: line }); continue }
    const li = line.match(/^[-•]\s+(.*)$/)
    if (li) { blocks.push({ type: 'li', text: li[1] }); continue }
    blocks.push({ type: 'p', text: line })
  }
  return { blocks, reqLines }
}

export default function LegalDocPage({ docKey }) {
  const { lang } = useI18n()
  const [docLang, setDocLang] = useState(['ru', 'uz', 'en'].includes(lang) ? lang : 'ru')
  // Следуем за языком сайта (переключатель в шапке); локальный переключатель ниже — ручной override.
  useEffect(() => { if (['ru', 'uz', 'en'].includes(lang)) setDocLang(lang) }, [lang])
  const doc = DOCS[docKey]
  const Icon = doc.icon
  const title = TITLES[docKey][docLang]

  useDocumentMeta({ title: `${title} — CiteX`, description: `CiteX (citex.uz) — ${title}.` })

  const { blocks, reqLines } = useMemo(() => parse(doc[docLang] || doc.ru), [docKey, docLang])

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex items-center justify-between gap-4 mb-6">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          <ArrowLeft className="w-4 h-4" /> {BACK[docLang]}
        </Link>
        {/* Переключатель языка документа (RU/UZ/EN) — тексты официальные */}
        <div className="inline-flex rounded-full border border-border overflow-hidden">
          {LANGS.map(l => (
            <button
              key={l.code}
              onClick={() => setDocLang(l.code)}
              className={`px-3 py-1 text-xs font-semibold transition-colors ${docLang === l.code ? 'bg-primary text-white' : 'bg-card text-muted-foreground hover:bg-muted'}`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <h1 className="text-3xl font-bold mb-2 flex items-start gap-3 text-foreground">
        <Icon className="w-8 h-8 text-primary shrink-0 mt-1" />
        <span className="text-balance">{title}</span>
      </h1>
      <p className="text-sm text-muted-foreground mb-8">{EDITION[docLang]}</p>

      <article className="space-y-3 text-sm text-muted-foreground leading-relaxed">
        {blocks.map((b, i) => {
          if (b.type === 'h') return <h2 key={i} className="text-base font-semibold text-foreground pt-5 first:pt-0">{b.text}</h2>
          if (b.type === 'li') return <p key={i} className="flex gap-2 pl-1"><span className="text-primary shrink-0">•</span><span>{b.text}</span></p>
          return <p key={i}>{b.text}</p>
        })}

        {reqLines.length > 0 && (
          <div className="mt-8 rounded-xl border border-border bg-muted/40 p-5">
            <h2 className="text-base font-semibold text-foreground mb-3">{OPERATOR_LABEL[docLang]}</h2>
            <div className="space-y-1 text-sm text-foreground">
              {reqLines.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          </div>
        )}
      </article>
    </div>
  )
}
