import { Link } from 'react-router-dom'
import { Search, Upload, Bot, Quote, ArrowRight } from 'lucide-react'
import { useI18n, pick } from '../../i18n/index'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export function ToolsSection() {
  const { lang } = useI18n()

  const tools = [
    {
      to: '/plagiarism',
      color: 'amber',
      icon: Search,
      title: pick(lang, 'Проверка заимствований', 'O\'xshashlik tekshiruvi', 'Plagiarism check'),
      desc: pick(
        lang,
        'Сравнение PDF с корпусом 14M+ научных работ. Подсветка совпадений + PDF-отчёт.',
        "14 mln+ ilmiy ishlar korpusi bilan matn o'xshashligini tahlil qilish.",
        'Compare a PDF against a corpus of 14M+ scholarly works. Match highlighting + PDF report.'
      ),
      cta: pick(lang, 'Проверить', 'Tekshirish', 'Check'),
    },
    {
      to: '/tools',
      color: 'emerald',
      icon: Upload,
      title: pick(lang, 'Подать статью', 'Maqola yuborish', 'Submit article'),
      desc: pick(
        lang,
        'PDF загружается, автоматически проверяется на заимствования, уходит редактору.',
        'Yuklash vaqtida avtomatik o\'xshashlik tahlili. Redaktor tomonidan ko\'rib chiqiladi.',
        'The PDF is uploaded, automatically checked for plagiarism, and sent to the editor.'
      ),
      cta: pick(lang, 'Подать', 'Yuborish', 'Submit'),
    },
    {
      to: '/ai-chat',
      color: 'indigo',
      icon: Bot,
      title: pick(lang, 'AI Ассистент', 'AI Yordamchi', 'AI Assistant'),
      desc: pick(
        lang,
        'Задаёте вопрос — RAG находит ответ в 14M+ работ, с цитатами и ссылками.',
        "Savolingizni bering — tizim 14 mln+ ishlar ichidan javob topadi, manbalar bilan.",
        'Ask a question — RAG finds the answer across 14M+ works, with citations and references.'
      ),
      cta: pick(lang, 'Открыть', 'Boshlash', 'Open'),
    },
    {
      to: '/bibliography',
      color: 'blue',
      icon: Quote,
      title: pick(lang, 'Экспорт цитирования', 'Iqtibos olish', 'Citation export'),
      desc: pick(
        lang,
        'На любой статье — BibTeX, RIS, APA, MLA, ГОСТ и каталожная карточка PDF.',
        "Har bir maqola uchun: BibTeX, RIS, APA, MLA, GOST va katalog kartasi PDF.",
        'On any article — BibTeX, RIS, APA, MLA, GOST and a catalog card PDF.'
      ),
      cta: pick(lang, 'К статьям', "Maqolalar", 'To articles'),
    },
  ]

  const colorMap = {
    amber:   'from-amber-500/10 to-amber-500/5 border-amber-200 text-amber-700 hover:border-amber-400',
    emerald: 'from-emerald-500/10 to-emerald-500/5 border-emerald-200 text-emerald-700 hover:border-emerald-400',
    indigo:  'from-indigo-500/10 to-indigo-500/5 border-indigo-200 text-indigo-700 hover:border-indigo-400',
    blue:    'from-blue-500/10 to-blue-500/5 border-blue-200 text-blue-700 hover:border-blue-400',
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="text-center mb-10">
        <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
          {pick(lang, 'Инструменты для исследователей', "Tadqiqotchilar uchun vositalar", 'Tools for researchers')}
        </h2>
        <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto">
          {pick(
            lang,
            'CiteX — это не только база, но и полный набор инструментов для ускорения твоей работы.',
            "CiteX — bu nafaqat ma'lumotlar bazasi, balki tadqiqotingizni tezlashtiradigan to'liq to'plamdir.",
            'CiteX is not just a database, but a full set of tools to speed up your work.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tools.map((tool) => {
          const Icon = tool.icon
          return (
            <Link
              key={tool.to}
              to={tool.to}
              className={cn(
                "group relative overflow-hidden rounded-2xl border-2 p-6 bg-gradient-to-br transition-all flex flex-col",
                colorMap[tool.color]
              )}
            >
              <Icon className="w-8 h-8 mb-3 shrink-0" />
              <h3 className="text-base font-semibold text-foreground mb-1.5 leading-tight min-h-[2.5rem]">{tool.title}</h3>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed flex-1">{tool.desc}</p>
              <div className="flex items-center gap-1.5 text-sm font-medium mt-auto">
                {tool.cta}
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
