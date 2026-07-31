import { Link } from 'react-router-dom'
import { Bot, Quote, BookOpen, FileCheck, Search, ArrowRight } from 'lucide-react'
import { useI18n, pick } from '../i18n/index'
import { useAuth } from '../context/AuthContext'
import useDocumentMeta from '../utils/useDocumentMeta'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export default function ToolsPage() {
  const { lang } = useI18n()
  const { user } = useAuth()

  useDocumentMeta({
    title: pick(lang, 'Инструменты — CiteX', 'Asboblar — CiteX', 'Tools — CiteX'),
    description: pick(
      lang,
      'AI-инструменты для исследователей: Q&A, импорт цитат, библиография, проверка ссылок и плагиат.',
      "Tadqiqotchilar uchun AI-asboblar: Q&A, iqtiboslarni import qilish, bibliografiya, havolalarni tekshirish va plagiat.",
      'AI tools for researchers: Q&A, citation import, bibliography, reference checking and plagiarism.'
    ),
  })

  const tools = [
    {
      to: '/ai-chat',
      color: 'indigo',
      icon: Bot,
      title: pick(lang, 'Q&A — AI Ассистент', 'Q&A — AI Yordamchi', 'Q&A — AI Assistant'),
      desc: pick(
        lang,
        'Задаёте научный вопрос — система отвечает с цитатами из 22M+ работ.',
        "Ilmiy savol bering — tizim 22 mln+ ishlar ichidan iqtiboslar bilan javob beradi.",
        'Ask a research question — the system answers with citations from 22M+ works.'
      ),
      cta: pick(lang, 'Открыть', 'Boshlash', 'Open'),
    },
    {
      to: '/citation-import',
      color: 'teal',
      icon: Quote,
      title: pick(lang, 'Импорт цитат', 'Iqtiboslarni import', 'Citation import'),
      desc: pick(
        lang,
        'Вставляете тезис — находим источник под каждое утверждение и готовую ссылку (APA, ГОСТ, MLA...).',
        "Tezisingizni joylashtiring — biz har bir da'voga manba va tayyor iqtibos topamiz (APA, GOST, MLA...).",
        'Paste your thesis — we find a source for every statement and a ready-made citation (APA, GOST, MLA...).'
      ),
      cta: pick(lang, 'Импортировать', 'Import qilish', 'Import'),
    },
    {
      to: '/bibliography',
      color: 'blue',
      icon: BookOpen,
      title: pick(lang, 'Библиография', 'Bibliografiya', 'Bibliography'),
      desc: pick(
        lang,
        'Собираете список источников и экспортируете в BibTeX, RIS, Word или 10 форматов цитирования.',
        'Manbalar ro\'yxatini yig\'ing va BibTeX, RIS, Word yoki 10 ta iqtibos formatida eksport qiling.',
        'Build a list of sources and export to BibTeX, RIS, Word or 10 citation formats.'
      ),
      cta: pick(lang, 'Открыть', 'Ochish', 'Open'),
    },
    {
      to: '/reference-check',
      color: 'emerald',
      icon: FileCheck,
      title: pick(lang, 'Проверка ссылок', 'Havolalarni tekshirish', 'Reference check'),
      desc: pick(
        lang,
        'Проверяем список литературы вашей статьи: существование, метаданные и корректность форматирования.',
        'Maqolangizdagi havolalar ro\'yxatini tekshiramiz: mavjudligi, metama\'lumotlar va formatlash.',
        'We check your article\'s reference list: existence, metadata and formatting correctness.'
      ),
      cta: pick(lang, 'Проверить', 'Tekshirish', 'Check'),
    },
    {
      to: '/plagiarism',
      color: 'amber',
      icon: Search,
      title: pick(lang, 'Проверка заимствований', "O'xshashlik tekshiruvi", 'Plagiarism check'),
      desc: pick(
        lang,
        'Сравниваем текст с корпусом 22M+ научных работ. Подсветка совпадений + PDF-отчёт.',
        "Matnni 22 mln+ ilmiy ishlar korpusi bilan solishtiramiz. Mosliklarni belgilash + PDF hisobot.",
        'We compare the text against a corpus of 22M+ research works. Match highlighting + PDF report.'
      ),
      cta: pick(lang, 'Проверить', 'Tekshirish', 'Check'),
    },
  ]

  const colorMap = {
    indigo:  'from-indigo-500/10 to-indigo-500/5 border-indigo-200 text-indigo-700 hover:border-indigo-400',
    teal:    'from-teal-500/10 to-teal-500/5 border-teal-200 text-teal-700 hover:border-teal-400',
    blue:    'from-blue-500/10 to-blue-500/5 border-blue-200 text-blue-700 hover:border-blue-400',
    emerald: 'from-emerald-500/10 to-emerald-500/5 border-emerald-200 text-emerald-700 hover:border-emerald-400',
    amber:   'from-amber-500/10 to-amber-500/5 border-amber-200 text-amber-700 hover:border-amber-400',
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="relative overflow-hidden bg-primary">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <h1 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            {pick(lang, 'Инструменты', 'Asboblar', 'Tools')}
          </h1>
          <p className="text-white/75 text-sm sm:text-base leading-relaxed max-w-3xl">
            {pick(
              lang,
              'CiteX — это не только база, но и полный набор AI-инструментов для ускорения научной работы.',
              "CiteX — bu nafaqat ma'lumotlar bazasi, balki tadqiqotingizni tezlashtiradigan to'liq AI-asboblar to'plami.",
              'CiteX is not just a database, but a full set of AI tools to accelerate your research.'
            )}
          </p>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        <div className="inline-flex items-center gap-1.5 bg-muted rounded-xl px-4 py-2 text-sm">
          <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors">{pick(lang, 'Главная', 'Bosh sahifa', 'Home')}</Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-foreground font-medium">{pick(lang, 'Инструменты', 'Asboblar', 'Tools')}</span>
        </div>
      </div>

      {/* Tool grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {tools.map((tool) => {
            const Icon = tool.icon
            return (
              <Link
                key={tool.to}
                to={tool.to}
                className={cn(
                  'group relative overflow-hidden rounded-2xl border-2 p-6 bg-gradient-to-br transition-all flex flex-col',
                  colorMap[tool.color]
                )}
              >
                <Icon className="w-8 h-8 mb-3 shrink-0" />
                <h3 className="text-base font-semibold text-foreground mb-1.5 leading-tight">{tool.title}</h3>
                <p className="text-xs text-muted-foreground mb-4 leading-relaxed flex-1">{tool.desc}</p>
                <div className="flex items-center gap-1.5 text-sm font-medium mt-auto">
                  {tool.cta}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            )
          })}
        </div>

        {!user && (
          <div className="mt-8 text-center bg-muted/50 rounded-2xl border border-border p-6">
            <p className="text-sm text-muted-foreground mb-3">
              {pick(
                lang,
                'Чтобы пользоваться инструментами, войдите или зарегистрируйтесь.',
                'Asboblardan foydalanish uchun tizimga kiring yoki ro\'yxatdan o\'ting.',
                'To use the tools, log in or sign up.'
              )}
            </p>
            <div className="flex items-center justify-center gap-3">
              <Link to="/login" className="px-5 py-2.5 rounded-full border border-border text-sm font-medium text-foreground hover:border-primary/40 transition-colors">
                {pick(lang, 'Войти', 'Kirish', 'Log in')}
              </Link>
              <Link to="/register" className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
                {pick(lang, 'Регистрация', 'Ro\'yxatdan o\'tish', 'Sign up')}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
