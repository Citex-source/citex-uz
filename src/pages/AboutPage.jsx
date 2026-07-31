import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Shield, BookOpen, Scale, Copyright, FileCheck, ArrowRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { subscribersApi } from '../lib/api'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'
import { faqData, FaqAccordionItem } from './FaqPage'

const linkCardsData = {
  ru: [
    { icon: Shield, label: 'Политика конфиденциальности', to: '/privacy' },
    { icon: FileCheck, label: 'Пользовательское соглашение', to: '/terms' },
    { icon: Scale, label: 'Тарифы и оплата', to: '/pricing' },
    { icon: BookOpen, label: 'Поддержка', to: '/support' },
    { icon: FileText, label: 'FAQ', to: '/faq' },
  ],
  uz: [
    { icon: Shield, label: 'Maxfiylik siyosati', to: '/privacy' },
    { icon: FileCheck, label: 'Foydalanuvchi shartnomasi', to: '/terms' },
    { icon: Scale, label: "Tariflar va to'lov", to: '/pricing' },
    { icon: BookOpen, label: "Qo'llab-quvvatlash", to: '/support' },
    { icon: FileText, label: 'FAQ', to: '/faq' },
  ],
  en: [
    { icon: Shield, label: 'Privacy Policy', to: '/privacy' },
    { icon: FileCheck, label: 'Terms of Service', to: '/terms' },
    { icon: Scale, label: 'Pricing and Payment', to: '/pricing' },
    { icon: BookOpen, label: 'Support', to: '/support' },
    { icon: FileText, label: 'FAQ', to: '/faq' },
  ],
}

export function AboutPage() {
  const { lang } = useI18n()
  useDocumentMeta({
    title: pick(lang, 'О нас', 'Biz haqimizda', 'About Us'),
    description: pick(lang, 'CiteX — научная электронная библиотека для исследований и публикаций.', 'CiteX — tadqiqotlar va nashrlar uchun ilmiy elektron kutubxona.', 'CiteX — a scholarly digital library for research and publications.'),
  })
  const linkCards = pick(lang, linkCardsData.ru, linkCardsData.uz, linkCardsData.en)
  const [subEmail, setSubEmail] = useState('')
  const [subLoading, setSubLoading] = useState(false)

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
    <div className="min-h-screen bg-background">
      {/* Hero Section — teal background */}
      <div className="relative overflow-hidden bg-primary">
        {/* Geometric diamond pattern */}
        <svg className="absolute right-0 top-0 w-[55%] h-full opacity-[0.08] pointer-events-none" viewBox="0 0 600 500" fill="none">
          <g stroke="#ffffff" strokeWidth="0.8">
            <path d="M250,60 L300,30 L350,60 L350,120 L300,150 L250,120Z" />
            <path d="M300,30 L300,90 M350,60 L300,90 L250,60" />
            <path d="M350,60 L400,30 L450,60 L450,120 L400,150 L350,120Z" />
            <path d="M400,30 L400,90 M450,60 L400,90 L350,60" />
            <path d="M450,60 L500,30 L550,60 L550,120 L500,150 L450,120Z" />
            <path d="M500,30 L500,90 M550,60 L500,90 L450,60" />
            <path d="M300,150 L350,120 L400,150 L400,210 L350,240 L300,210Z" />
            <path d="M350,120 L350,180 M400,150 L350,180 L300,150" />
            <path d="M400,150 L450,120 L500,150 L500,210 L450,240 L400,210Z" />
            <path d="M450,120 L450,180 M500,150 L450,180 L400,150" />
            <path d="M350,240 L400,210 L450,240 L450,300 L400,330 L350,300Z" />
            <path d="M400,210 L400,270 M450,240 L400,270 L350,240" />
            <path d="M450,240 L500,210 L550,240 L550,300 L500,330 L450,300Z" />
            <path d="M500,210 L500,270 M550,240 L500,270 L450,240" />
            <path d="M400,330 L450,300 L500,330 L500,390 L450,420 L400,390Z" />
            <path d="M450,300 L450,360 M500,330 L450,360 L400,330" />
          </g>
        </svg>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <h1 className="text-3xl sm:text-4xl font-bold text-white mb-4">{pick(lang, 'О нас', 'Biz haqimizda', 'About Us')}</h1>
          <p className="text-white/70 text-sm sm:text-base leading-relaxed max-w-3xl">
            {pick(lang,
              'CiteX — научная электронная библиотека, предлагающая широкий выбор журналов для исследований и публикаций. Поддерживая открытую науку, платформа способствует популяризации науки, общественному контролю качества и междисциплинарным исследованиям. Откройте для себя журналы, способствующие развитию науки и международной цитируемости.',
              "CiteX — tadqiqotlar va nashrlar uchun keng tanlangan jurnallarni taqdim etuvchi ilmiy elektron kutubxona. Ochiq fanni qo'llab-quvvatlab, platforma fanni ommalashtirishga, sifatni jamoatchilik nazoratiga va fanlararo tadqiqotlarga ko'maklashadi. Fan rivojlanishi va xalqaro iqtibosga yordam beruvchi jurnallarni kashf eting.",
              'CiteX is a scholarly digital library offering a wide selection of journals for research and publications. Supporting open science, the platform fosters the popularization of science, public quality control, and interdisciplinary research. Discover journals that advance science and international citation.')}
          </p>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        <div className="inline-flex items-center gap-1.5 bg-muted rounded-xl px-4 py-2 text-sm">
          <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors">{pick(lang, 'Главная', 'Bosh sahifa', 'Home')}</Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">{pick(lang, 'О нас', 'Biz haqimizda', 'About Us')}</span>
        </div>
      </div>

      {/* Main content: two-column layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* LEFT — link cards grid */}
          <div className="flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {linkCards.map((card, i) => (
                <Link
                  key={i}
                  to={card.to}
                  className="flex items-center gap-4 bg-card rounded-xl border border-border p-5 hover:border-primary/30 hover:shadow-lg transition-all group"
                >
                  <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    <card.icon className="w-5 h-5 text-primary" />
                  </div>
                  <span className="text-sm font-medium text-foreground leading-snug">{card.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* RIGHT — sidebar */}
          <div className="w-full lg:w-80 shrink-0 space-y-5">
            {/* Subscribe card */}
            <div className="bg-primary rounded-xl p-6 space-y-4">
              <h3 className="text-white font-bold text-lg">{pick(lang, 'Подписаться на рассылку', "Yangiliklarga obuna bo'lish", 'Subscribe to the newsletter')}</h3>
              <input
                type="text"
                placeholder={pick(lang, 'Ваше имя', 'Ismingiz', 'Your name')}
                className="w-full px-4 py-2.5 rounded-full border border-white/30 bg-transparent text-white placeholder:text-white/60 text-sm focus:outline-none focus:border-white transition-colors"
              />
              <input
                type="email"
                placeholder={pick(lang, 'Ваша почта', 'Elektron pochtangiz', 'Your email')}
                value={subEmail}
                onChange={(e) => setSubEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubscribe()}
                className="w-full px-4 py-2.5 rounded-full border border-white/30 bg-transparent text-white placeholder:text-white/60 text-sm focus:outline-none focus:border-white transition-colors"
              />
              <button
                onClick={handleSubscribe}
                disabled={subLoading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-primary font-medium text-sm hover:bg-white/90 transition-colors disabled:opacity-60"
              >
                {subLoading ? pick(lang, 'Отправка...', 'Yuborilmoqda...', 'Sending...') : pick(lang, 'Отправить', 'Yuborish', 'Send')}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* FAQ — свёрнут сюда из отдельной страницы (5-страничная структура) */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
            {pick(lang, 'Часто задаваемые вопросы', "Ko'p beriladigan savollar", 'Frequently Asked Questions')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {pick(lang, 'Популярные вопросы о платформе CiteX', 'CiteX platformasi haqida mashhur savollar', 'Popular questions about the CiteX platform')}
          </p>
        </div>
        <div className="space-y-8">
          {(faqData[lang] || faqData.ru).categories.map((cat) => {
            const Icon = cat.icon
            return (
              <section key={cat.id}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">{cat.title}</h3>
                </div>
                <div className="bg-card rounded-xl border border-border p-5">
                  {cat.items.map((item, i) => (
                    <FaqAccordionItem key={i} question={item.q} answer={item.a} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </div>

    </div>
  )
}
