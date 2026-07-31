import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, HelpCircle, Search, BookOpen, CreditCard, PenTool } from 'lucide-react'
import { useI18n } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export const faqData = {
  ru: {
    metaTitle: 'Часто задаваемые вопросы',
    metaDesc: 'Ответы на популярные вопросы об CiteX: регистрация, поиск статей, подписки, оплата и подача статей.',
    title: 'Часто задаваемые вопросы',
    subtitle: 'Найдите ответы на популярные вопросы о платформе CiteX',
    contactNote: 'Не нашли ответ?',
    contactLink: 'Свяжитесь с нами',
    categories: [
      {
        id: 'general',
        icon: HelpCircle,
        title: 'Общие вопросы',
        items: [
          {
            q: 'Что такое CiteX?',
            a: 'CiteX — это научная электронная библиотека Узбекистана, предоставляющая доступ к тысячам рецензируемых научных статей, журналов и исследований. Платформа объединяет авторов, исследователей и читателей и обеспечивает индексацию публикаций в международных базах данных.',
          },
          {
            q: 'Как зарегистрироваться?',
            a: 'Нажмите кнопку «Регистрация» в верхнем меню, укажите имя, email и пароль. На вашу почту придёт код подтверждения — введите его, и ваш аккаунт будет активирован. При регистрации вы автоматически получите 7 дней бесплатного пробного периода тарифа «Стандарт».',
          },
          {
            q: 'Нужна ли подписка для использования?',
            a: 'Базовый доступ к каталогу статей и информации об авторах бесплатный. Для скачивания PDF и использования AI-ассистента необходима подписка. Новые пользователи получают 7 дней бесплатного доступа к тарифу «Стандарт».',
          },
          {
            q: 'На каких языках доступна платформа?',
            a: 'Интерфейс платформы доступен на русском и узбекском языках. Научные статьи публикуются на языке оригинала — это может быть русский, узбекский, английский и другие языки.',
          },
        ],
      },
      {
        id: 'search',
        icon: Search,
        title: 'Поиск и статьи',
        items: [
          {
            q: 'Как искать статьи?',
            a: 'Воспользуйтесь AI-ассистентом: опишите тему, укажите ключевые слова, автора или журнал, и он поможет подобрать релевантные публикации и подготовить список литературы.',
          },
          {
            q: 'Как скачать PDF статьи?',
            a: 'Для скачивания PDF необходима активная подписка (любой тариф). Откройте нужную статью и нажмите кнопку «Скачать PDF». Если PDF не доступен для конкретной статьи, это будет указано на странице.',
          },
          {
            q: 'Что такое AI-ассистент?',
            a: 'AI-ассистент — это интеллектуальный помощник, который может отвечать на вопросы по научным статьям, помогать с поиском релевантных публикаций и предоставлять краткие обзоры. Доступен в тарифах «Стандарт» (с лимитом запросов) и «Премиум» (безлимитно).',
          },
          {
            q: 'Можно ли искать в международных базах?',
            a: 'Да, помимо базы CiteX, платформа использует OpenAlex — открытую международную базу, содержащую более 250 миллионов научных работ. AI-ассистент может опираться на эти данные при подборе публикаций.',
          },
          {
            q: 'Как цитировать статью?',
            a: 'На странице каждой статьи есть кнопка «Как цитировать», которая показывает готовую библиографическую ссылку. Вы можете скопировать её одним нажатием и вставить в свою работу.',
          },
        ],
      },
      {
        id: 'billing',
        icon: CreditCard,
        title: 'Подписки и оплата',
        items: [
          {
            q: 'Какие тарифы доступны?',
            a: 'Доступны три тарифа: «Базовый» (список чтения, скачивание PDF), «Стандарт» (всё из Базового + AI-ассистент с лимитом) и «Премиум» (всё из Стандарта + безлимитный AI и приоритетная поддержка). Подробнее — на странице тарифов.',
          },
          {
            q: 'Как работает бесплатный пробный период?',
            a: 'При регистрации каждый новый пользователь автоматически получает 7 дней тарифа «Стандарт» бесплатно. Пробный период включает все возможности тарифа. По истечении 7 дней вы можете выбрать любой платный тариф для продолжения.',
          },
          {
            q: 'Как оплатить подписку?',
            a: 'Мы принимаем оплату через Payme, Click и банковские карты (Visa, MasterCard, Humo, UzCard). Выберите тариф, нажмите «Выбрать план» и следуйте инструкциям. Оплата происходит моментально.',
          },
          {
            q: 'Могу ли я отменить подписку?',
            a: 'Да, вы можете отменить подписку в любое время через личный кабинет. После отмены доступ сохраняется до конца оплаченного периода. Автоматическое продление будет отключено.',
          },
          {
            q: 'Возможен ли возврат средств?',
            a: 'Возврат возможен в течение 3 дней после оплаты, если вы не использовали платные функции. Для запроса возврата свяжитесь с поддержкой через страницу контактов или email info@citex.uz.',
          },
        ],
      },
      {
        id: 'authors',
        icon: PenTool,
        title: 'Для авторов',
        items: [
          {
            q: 'Как подать статью на публикацию?',
            a: 'Зарегистрируйтесь на платформе и перейдите в раздел «Подать статью». Заполните форму: название, аннотацию, ключевые слова, выберите категорию и журнал, загрузите текст. После отправки статья поступит на рассмотрение.',
          },
          {
            q: 'Как проходит модерация статей?',
            a: 'После подачи статья проходит проверку редакторами. Срок рассмотрения — до 5 рабочих дней. Вы получите уведомление о результате: статья может быть одобрена, отправлена на доработку или отклонена с комментарием редактора.',
          },
          {
            q: 'Будет ли моя статья индексирована?',
            a: 'Да, все одобренные и опубликованные статьи индексируются в базе CiteX и доступны для поиска. Мы также работаем над интеграцией с международными индексирующими системами.',
          },
          {
            q: 'Могу ли я отслеживать статус своей заявки?',
            a: 'Да, в разделе «Подать статью» → «Мои заявки» вы можете видеть статус всех поданных статей: на рассмотрении, одобрена, отклонена. Там же отображаются комментарии редакторов.',
          },
        ],
      },
    ],
  },
  uz: {
    metaTitle: "Ko'p beriladigan savollar",
    metaDesc: "CiteX haqida tez-tez beriladigan savollarga javoblar: ro'yxatdan o'tish, maqolalarni qidirish, obunalar, to'lov va maqola yuborish.",
    title: "Ko'p beriladigan savollar",
    subtitle: "CiteX platformasi haqida mashhur savollarga javob toping",
    contactNote: 'Javob topmadingizmi?',
    contactLink: 'Biz bilan bog\'laning',
    categories: [
      {
        id: 'general',
        icon: HelpCircle,
        title: 'Umumiy savollar',
        items: [
          {
            q: "CiteX nima?",
            a: "CiteX — O'zbekistonning ilmiy elektron kutubxonasi bo'lib, minglab taqrizlangan ilmiy maqolalar, jurnallar va tadqiqotlarga kirish imkonini beradi. Platforma mualliflar, tadqiqotchilar va o'quvchilarni birlashtiradi hamda nashrlarni xalqaro ma'lumotlar bazalarida indeksatsiya qilishni ta'minlaydi.",
          },
          {
            q: "Qanday ro'yxatdan o'tish mumkin?",
            a: "Yuqori menyuda «Ro'yxatdan o'tish» tugmasini bosing, ism, email va parolni kiriting. Pochtangizga tasdiqlash kodi keladi — uni kiriting va hisobingiz faollashtiriladi. Ro'yxatdan o'tganingizda avtomatik ravishda 7 kunlik «Standart» tarifi bepul beriladi.",
          },
          {
            q: "Foydalanish uchun obuna kerakmi?",
            a: "Maqolalar katalogi va mualliflar haqida ma'lumotlarga asosiy kirish bepul. PDF yuklab olish va AI-yordamchidan foydalanish uchun obuna kerak. Yangi foydalanuvchilar 7 kunlik bepul «Standart» tarifiga ega bo'ladi.",
          },
          {
            q: "Platforma qaysi tillarda mavjud?",
            a: "Platforma interfeysi rus va o'zbek tillarida mavjud. Ilmiy maqolalar asl tilida — rus, o'zbek, ingliz va boshqa tillarda nashr etiladi.",
          },
        ],
      },
      {
        id: 'search',
        icon: Search,
        title: "Qidiruv va maqolalar",
        items: [
          {
            q: "Maqolalarni qanday qidirish mumkin?",
            a: "AI-yordamchidan foydalaning: mavzuni tasvirlab bering, kalit so'zlar, muallif yoki jurnalni ko'rsating — u tegishli nashrlarni tanlashga va adabiyotlar ro'yxatini tayyorlashga yordam beradi.",
          },
          {
            q: "Maqolaning PDFini qanday yuklab olish mumkin?",
            a: "PDF yuklab olish uchun faol obuna (istalgan tarif) kerak. Kerakli maqolani oching va «PDF yuklab olish» tugmasini bosing. Agar PDF ma'lum bir maqola uchun mavjud bo'lmasa, bu sahifada ko'rsatiladi.",
          },
          {
            q: "AI-yordamchi nima?",
            a: "AI-yordamchi — ilmiy maqolalar bo'yicha savollarga javob bera oladigan, tegishli nashrlarni qidirishda yordam beradigan va qisqacha sharhlar taqdim etadigan aqlli yordamchi. «Standart» (cheklangan so'rovlar) va «Premium» (cheksiz) tariflarida mavjud.",
          },
          {
            q: "Xalqaro bazalarda qidirish mumkinmi?",
            a: "Ha, CiteX bazasidan tashqari, platforma 250 milliondan ortiq ilmiy ishlarni o'z ichiga olgan ochiq xalqaro baza — OpenAlex dan ham foydalanadi. AI-yordamchi nashrlarni tanlashda ushbu ma'lumotlarga tayanishi mumkin.",
          },
          {
            q: "Maqolani qanday iqtibos keltirish mumkin?",
            a: "Har bir maqola sahifasida «Qanday iqtibos keltirish» tugmasi mavjud bo'lib, tayyor bibliografik havolani ko'rsatadi. Uni bir bosish bilan nusxalashingiz va ishingizga qo'yishingiz mumkin.",
          },
        ],
      },
      {
        id: 'billing',
        icon: CreditCard,
        title: "Obunalar va to'lov",
        items: [
          {
            q: "Qanday tariflar mavjud?",
            a: "Uchta tarif mavjud: «Oddiy» (o'qish ro'yxati, PDF yuklab olish), «Standart» (Oddiyning hammasi + cheklangan AI-yordamchi) va «Premium» (Standartning hammasi + cheksiz AI va ustuvor yordam). Batafsil — tariflar sahifasida.",
          },
          {
            q: "Bepul sinov davri qanday ishlaydi?",
            a: "Ro'yxatdan o'tganida har bir yangi foydalanuvchi avtomatik ravishda 7 kunlik «Standart» tarifini bepul oladi. Sinov davri tarifning barcha imkoniyatlarini o'z ichiga oladi. 7 kundan so'ng davom ettirish uchun istalgan pullik tarifni tanlashingiz mumkin.",
          },
          {
            q: "Obuna uchun qanday to'lash mumkin?",
            a: "Biz Payme, Click va bank kartalari (Visa, MasterCard, Humo, UzCard) orqali to'lovni qabul qilamiz. Tarifni tanlang, «Rejani tanlash» tugmasini bosing va ko'rsatmalarga amal qiling. To'lov bir zumda amalga oshadi.",
          },
          {
            q: "Obunani bekor qilsam bo'ladimi?",
            a: "Ha, obunani istalgan vaqtda shaxsiy kabinet orqali bekor qilishingiz mumkin. Bekor qilingandan so'ng to'langan davr tugagunicha kirish imkoniyati saqlanadi. Avtomatik uzaytirish o'chiriladi.",
          },
          {
            q: "Pul qaytarilishi mumkinmi?",
            a: "To'lovdan keyin 3 kun ichida, agar pullik funksiyalardan foydalanmagan bo'lsangiz, qaytarish mumkin. Qaytarish so'rovi uchun aloqa sahifasi yoki info@citex.uz elektron pochtasi orqali yordam xizmatiga murojaat qiling.",
          },
        ],
      },
      {
        id: 'authors',
        icon: PenTool,
        title: 'Mualliflar uchun',
        items: [
          {
            q: "Maqolani nashrga qanday topshirish mumkin?",
            a: "Platformada ro'yxatdan o'ting va «Maqola yuborish» bo'limiga o'ting. Shaklni to'ldiring: nom, annotatsiya, kalit so'zlar, kategoriya va jurnalni tanlang, matnni yuklang. Yuborilgandan so'ng maqola ko'rib chiqishga tushadi.",
          },
          {
            q: "Maqolalar moderatsiyasi qanday o'tadi?",
            a: "Topshirilgandan so'ng maqola muharrirlar tomonidan tekshiriladi. Ko'rib chiqish muddati — 5 ish kunigacha. Natija haqida xabar olasiz: maqola tasdiqlanishi, qayta ishlashga yuborilishi yoki muharrir izohi bilan rad etilishi mumkin.",
          },
          {
            q: "Mening maqolam indeksatsiya qilinadimi?",
            a: "Ha, barcha tasdiqlangan va nashr etilgan maqolalar CiteX bazasida indeksatsiya qilinadi va qidiruv uchun mavjud. Biz xalqaro indeksatsiya tizimlari bilan integratsiya ustida ham ishlamoqdamiz.",
          },
          {
            q: "Arizam holatini kuzatishim mumkinmi?",
            a: "Ha, «Maqola yuborish» → «Mening arizalarim» bo'limida barcha topshirilgan maqolalar holatini ko'rishingiz mumkin: ko'rib chiqilmoqda, tasdiqlangan, rad etilgan. U yerda muharrirlar izohlari ham ko'rsatiladi.",
          },
        ],
      },
    ],
  },
}

export function FaqAccordionItem({ question, answer }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-border/50 last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 py-4 text-left text-foreground font-medium hover:text-primary transition-colors"
      >
        <span>{question}</span>
        <ChevronDown className={cn('w-5 h-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      <div
        className={cn(
          'overflow-hidden transition-all duration-200',
          open ? 'max-h-[500px] opacity-100 pb-4' : 'max-h-0 opacity-0'
        )}
      >
        <p className="text-sm text-muted-foreground leading-relaxed pr-8">{answer}</p>
      </div>
    </div>
  )
}

export default function FaqPage() {
  const { lang } = useI18n()
  const data = faqData[lang] || faqData.ru

  useDocumentMeta({
    title: data.metaTitle,
    description: data.metaDesc,
  })

  return (
    <div className="min-h-screen py-16 bg-background">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-14">
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">{data.title}</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">{data.subtitle}</p>
        </div>

        {/* FAQ Categories */}
        <div className="space-y-10">
          {data.categories.map((cat) => {
            const Icon = cat.icon
            return (
              <section key={cat.id}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <h2 className="text-xl font-semibold text-foreground">{cat.title}</h2>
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

        {/* Contact note */}
        <div className="mt-14 text-center">
          <p className="text-muted-foreground">
            {data.contactNote}{' '}
            <a href="mailto:support@citex.uz" className="text-primary font-medium hover:underline">
              {data.contactLink}
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
