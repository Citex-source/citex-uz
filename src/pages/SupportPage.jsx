import { Link } from 'react-router-dom'
import { LifeBuoy, Mail, Send, ArrowLeft } from 'lucide-react'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'

export default function SupportPage() {
  const { lang } = useI18n()
  useDocumentMeta({
    title: pick(lang, 'Поддержка — CiteX', 'Qoʻllab-quvvatlash — CiteX', 'Support — CiteX'),
    description: 'Связаться со службой поддержки CiteX (citex.uz).',
  })
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-primary hover:underline mb-6">
        <ArrowLeft className="w-4 h-4" /> {pick(lang, 'На главную', 'Bosh sahifa', 'Home')}
      </Link>
      <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
        <LifeBuoy className="w-8 h-8 text-primary" />
        {pick(lang, 'Поддержка', 'Qoʻllab-quvvatlash', 'Support')}
      </h1>
      <p className="text-muted-foreground mb-8">
        {pick(lang,
          'По вопросам работы сервиса, оплаты и техническим проблемам свяжитесь с нами. Обычно отвечаем в течение 24 часов.',
          'Savollar, toʻlovlar va texnik muammolar boʻyicha biz bilan bogʻlaning. Odatda 24 soat ichida javob beramiz.',
          'For questions about the service, payments, and technical issues, contact us. We usually respond within 24 hours.')}
      </p>

      <div className="grid sm:grid-cols-2 gap-4 mb-8">
        <a href="mailto:info@citex.uz" className="flex items-center gap-3 rounded-xl border p-4 hover:bg-muted/50 transition">
          <Mail className="w-6 h-6 text-primary" />
          <div>
            <div className="font-semibold">Email</div>
            <div className="text-sm text-muted-foreground">info@citex.uz</div>
          </div>
        </a>
        <a href="https://t.me/citex_uz" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border p-4 hover:bg-muted/50 transition">
          <Send className="w-6 h-6 text-primary" />
          <div>
            <div className="font-semibold">Telegram</div>
            <div className="text-sm text-muted-foreground">@citex_uz</div>
          </div>
        </a>
      </div>

      <div className="text-sm text-muted-foreground leading-relaxed space-y-2">
        <p>
          {pick(lang,
            'При обращении укажите ваш логин (email) и краткое описание проблемы — это ускорит ответ.',
            'Murojaatda loginingiz (email) va muammoning qisqacha tavsifini koʻrsating — bu javobni tezlashtiradi.',
            'When contacting us, include your login (email) and a brief description of the problem — this will speed up the response.')}
        </p>
        <p>
          {pick(lang, 'Правовые документы', 'Tegishli hujjatlar', 'Legal documents')}: <Link to="/privacy" className="text-primary hover:underline">{pick(lang, 'Политика конфиденциальности', 'Maxfiylik siyosati', 'Privacy Policy')}</Link> · <Link to="/terms" className="text-primary hover:underline">{pick(lang, 'Пользовательское соглашение', 'Foydalanuvchi shartnomasi', 'Terms of Service')}</Link> · <Link to="/pricing" className="text-primary hover:underline">{pick(lang, 'Тарифы', 'Tariflar', 'Pricing')}</Link>
        </p>
      </div>
    </div>
  )
}
