import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Send, Instagram, Facebook, Mail } from 'lucide-react'
import { subscribersApi } from '../../lib/api'
import { useI18n, pick } from '../../i18n/index'
import { BRAND } from '../../config/brand'
import { openCookieSettings } from '../../utils/cookieConsent'
import toast from 'react-hot-toast'

export function Footer() {
  const { lang } = useI18n()
  const [subEmail, setSubEmail] = useState('')

  const [subLoading, setSubLoading] = useState(false)

  const navColumns = [
    {
      title: pick(lang, 'Навигация', 'Navigatsiya', 'Navigation'),
      links: [
        { name: pick(lang, 'Главная', 'Bosh sahifa', 'Home'), href: '/' },
        { name: pick(lang, 'О нас', 'Biz haqimizda', 'About us'), href: '/about' },
        { name: 'FAQ', href: '/faq' },
        { name: pick(lang, 'Тарифы', 'Tariflar', 'Pricing'), href: '/pricing' },
        { name: 'Blog', href: '/blog' },
      ],
    },
    {
      title: pick(lang, 'Инструменты', 'Tadqiqotchilar uchun', 'Tools'),
      links: [
        { name: 'AI ' + pick(lang, 'ассистент', 'yordamchi', 'assistant'), href: '/ai-chat' },
        { name: pick(lang, 'Антиплагиат', 'Plagiat tekshiruvi', 'Plagiarism check'), href: '/plagiarism' },
        { name: pick(lang, 'Подбор литературы', 'Adabiyot tanlash', 'Literature selection'), href: '/bibliography' },
      ],
    },
    {
      title: pick(lang, 'Документы', 'Hujjatlar', 'Documents'),
      links: [
        { name: pick(lang, 'Пользовательское соглашение', 'Foydalanuvchi shartnomasi', 'Terms of Service'), href: '/terms' },
        { name: pick(lang, 'Политика конфиденциальности', 'Maxfiylik siyosati', 'Privacy Policy'), href: '/privacy' },
        { name: pick(lang, 'Согласие на обработку данных', 'Maʼlumotlarni qayta ishlashga rozilik', 'Consent to Data Processing'), href: '/consent' },
        { name: pick(lang, 'Политика cookie', 'Cookie siyosati', 'Cookie Policy'), href: '/cookie-policy' },
        { name: pick(lang, 'Авторские права', 'Mualliflik huquqi', 'Copyright'), href: '/page/copyright' },
        { name: pick(lang, 'Поддержка', "Qo'llab-quvvatlash", 'Support'), href: '/support' },
      ],
    },
  ]

  const handleSubscribe = async () => {
    if (!subEmail.trim() || !subEmail.includes('@')) {
      toast.error(pick(lang, 'Введите корректный email', 'To\'g\'ri email kiriting', 'Enter a valid email'))
      return
    }
    setSubLoading(true)
    try {
      const res = await subscribersApi.subscribe(subEmail)
      toast.success(res.data.message || pick(lang, 'Подписка оформлена!', 'Obuna rasmiylashtirildi!', 'Subscription completed!'))
      setSubEmail('')
    } catch {
      toast.error(pick(lang, 'Ошибка подписки', 'Obuna xatosi', 'Subscription error'))
    } finally {
      setSubLoading(false)
    }
  }

  return (
    <footer className="bg-primary text-white">
      {/* Subscription bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <span className="text-sm font-semibold whitespace-nowrap">{pick(lang, 'Оформите подписку:', 'Obuna:', 'Subscribe:')}</span>
          <div className="flex gap-2 w-full sm:w-auto sm:flex-1 max-w-md">
            <input
              type="email"
              value={subEmail}
              onChange={(e) => setSubEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubscribe()}
              placeholder={pick(lang, 'ваша почта', 'emailingiz', 'your email')}
              className="flex-1 px-4 py-2.5 rounded-full bg-white/15 border border-white/20 text-white placeholder:text-white/50 text-sm focus:outline-none focus:bg-white/20 transition-colors"
            />
            <button
              onClick={handleSubscribe}
              className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition-colors shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main footer */}
      <div className="border-t border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Logo + description */}
            <div className="md:col-span-2">
              <Link to="/" className="inline-flex items-center gap-1 mb-3">
                <span className="text-4xl font-bold">CiteX</span>
              </Link>
              <p className="text-sm text-white/60 mt-1">{pick(lang, 'Электронная библиотека', 'Ilmiy elektron kutubxona', 'Scientific electronic library')}</p>
            </div>

            {/* Nav columns */}
            {navColumns.map((col, i) => (
              <div key={i}>
                <h4 className="text-sm font-semibold mb-3">{col.title}</h4>
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        to={link.href}
                        className="text-sm text-white/60 hover:text-white transition-colors"
                      >
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trust line */}
      <div className="border-t border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-center">
          <p className="text-xs text-white/40">
            {pick(lang,
              `${BRAND.name} © 2026 | Ташкент, Узбекистан | Данные защищены SSL`,
              `${BRAND.name} © 2026 | Toshkent, O'zbekiston | Ma'lumotlar SSL bilan himoyalangan`,
              `${BRAND.name} © 2026 | Tashkent, Uzbekistan | Data protected with SSL`)}
            {' · '}
            <button onClick={openCookieSettings} className="text-white/40 hover:text-white/70 underline transition-colors">
              {pick(lang, 'Настройки cookie', 'Cookie sozlamalari', 'Cookie settings')}
            </button>
          </p>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-white/40">
              (c) Copyright 2026 - Все права защищены.
            </p>
            <div className="flex items-center gap-2">
              {[
                { Icon: Send, href: BRAND.telegram, title: 'Telegram' },
                { Icon: Instagram, href: BRAND.instagram, title: 'Instagram' },
                { Icon: Facebook, href: BRAND.facebook, title: 'Facebook' },
                { Icon: Mail, href: 'mailto:copyright@citex.uz?subject=Жалоба%20на%20нарушение%20авторских%20прав', title: 'Жалоба на авторские права (copyright@citex.uz)' },
              ].map(s => (
                <a
                  key={s.title}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.title}
                  className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25 transition-colors"
                >
                  <s.Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
