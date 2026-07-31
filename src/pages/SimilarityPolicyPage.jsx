import { Link } from 'react-router-dom'
import { Shield, Info, AlertTriangle, CheckCircle2, ArrowLeft } from 'lucide-react'
import { useI18n, pick } from '../i18n/index'

export default function SimilarityPolicyPage() {
  const { lang } = useI18n()

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link to="/plagiarism" className="inline-flex items-center gap-1 text-sm text-primary hover:underline mb-4">
        <ArrowLeft className="w-4 h-4" /> {pick(lang, 'К проверке', 'Tekshiruvga qaytish', 'Back to check')}
      </Link>

      <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
        <Shield className="w-8 h-8 text-primary" />
        {pick(lang, 'Политика: проверка заимствований', 'Siyosat: o\'xshashlik tekshiruvi', 'Policy: similarity check')}
      </h1>
      <p className="text-muted-foreground mb-8">
        {pick(lang,
          'Эта страница объясняет, как CiteX анализирует текстовые заимствования, что считается плагиатом, а что — нет, и как оспорить результат.',
          'Bu sahifa CiteX tomonidan matnli o\'xshashlikni qanday tahlil qilinishini, nima plagiat hisoblanishini va natijalarni qanday shikoyat qilish mumkinligini tushuntiradi.',
          'This page explains how CiteX analyzes textual similarity, what counts as plagiarism and what does not, and how to dispute a result.')}
      </p>

      <Section icon={<Info className="w-5 h-5 text-blue-600" />} title={pick(lang, 'Что проверяется', 'Nima tekshiriladi', 'What is checked')}>
        <p>
          Система сравнивает ваш PDF с корпусом ~18.8 млн научных фрагментов (собственная база CiteX + открытые scholarly-коллекции: OpenAlex, SciHub, PubMed, arXiv). Анализ — семантико-токенный: мы ищем как буквальные совпадения, так и пересказы.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Это <b>не</b> классический plagiarism detector в юридическом смысле, а система similarity retrieval. Результат — индикатор, а не приговор.
        </p>
      </Section>

      <Section icon={<Info className="w-5 h-5 text-blue-600" />} title="Формула (версия v2.0)">
        <div className="bg-muted/50 rounded-lg p-4 font-mono text-sm">
          total_overlap = |unique_tokens ∩ matched_source_tokens| / |unique_tokens| × 100%
        </div>
        <p className="mt-3 text-sm">
          Числитель — уникальные токены документа, попавшие в хотя бы один matched-span (чанк, прошедший порог cosine-сходства). Знаменатель — все уникальные токены документа после очистки.
        </p>
        <p className="mt-2 text-sm">Дополнительно считаются 4 метрики:</p>
        <ul className="text-sm list-disc pl-6 mt-1 space-y-1">
          <li><b>Без цитат</b> — оверлап за вычетом оформленных цитат (в кавычках)</li>
          <li><b>Один источник max</b> — макс. доля совпадения с одним конкретным источником</li>
          <li><b>Self-overlap</b> — совпадение с собственными работами автора (не нарушение)</li>
          <li><b>Без boilerplate</b> — оверлап за вычетом типовых научных формулировок</li>
        </ul>
      </Section>

      <Section icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} title={pick(lang, 'Что не считается нарушением', 'Nima plagiat hisoblanmaydi', 'What does not count as a violation')}>
        <ul className="text-sm list-disc pl-6 space-y-1.5">
          <li>Цитаты, оформленные в кавычках «…» / "…"</li>
          <li>Список литературы (автоматически отсекается перед анализом)</li>
          <li>Общенаучные формулировки (boilerplate): «в настоящей работе…», «известно, что…», etc.</li>
          <li>Совпадение с препринтом собственного авторства (self-overlap, preprint → статья)</li>
          <li>Стандартные названия методов, законов, определений</li>
          <li>Номенклатурная лексика и термины</li>
        </ul>
      </Section>

      <Section icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} title="Вердикт">
        <div className="space-y-2 text-sm">
          <div className="p-2 rounded bg-red-50 border border-red-200">
            <b className="text-red-700">Высокий</b> — <span className="font-mono">uncited_overlap ≥ 30% И max_single_source ≥ 15%</span>
            <p className="text-xs text-muted-foreground mt-1">Требуется ручная экспертиза редактора. Не означает автоматического отклонения — редактор смотрит на конкретные matched spans.</p>
          </div>
          <div className="p-2 rounded bg-amber-50 border border-amber-200">
            <b className="text-amber-700">Средний</b> — <span className="font-mono">uncited_overlap ≥ 15% ИЛИ max_single_source ≥ 10%</span>
            <p className="text-xs text-muted-foreground mt-1">Стоит проверить источники, которые дали наибольший overlap.</p>
          </div>
          <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
            <b className="text-emerald-700">Низкий</b> — ниже порогов выше
            <p className="text-xs text-muted-foreground mt-1">В пределах нормального научного цитирования.</p>
          </div>
        </div>
      </Section>

      <Section icon={<Info className="w-5 h-5 text-blue-600" />} title="Режимы проверки">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="p-3 rounded-lg border border-border">
            <b>Строгий</b> <span className="text-muted-foreground font-mono text-xs">cos ≥ 0.82</span>
            <p className="text-xs text-muted-foreground mt-1">Для редакторских проверок. Больше совпадений, меньше пропусков.</p>
          </div>
          <div className="p-3 rounded-lg border border-primary bg-primary/5">
            <b>Сбалансированный</b> <span className="text-muted-foreground font-mono text-xs">cos ≥ 0.88</span>
            <p className="text-xs text-muted-foreground mt-1">По умолчанию. Оптимальный баланс precision/recall.</p>
          </div>
          <div className="p-3 rounded-lg border border-border">
            <b>Мягкий</b> <span className="text-muted-foreground font-mono text-xs">cos ≥ 0.94</span>
            <p className="text-xs text-muted-foreground mt-1">Только почти идентичный текст. Для поиска прямых копий.</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          Режим влияет только на порог срабатывания по векторной близости. Финальный score и вердикт рассчитываются по одной формуле независимо от режима.
        </p>
      </Section>

      <Section icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} title="Хранение данных">
        <ul className="text-sm list-disc pl-6 space-y-1">
          <li>Загруженные PDF: хранятся 30 дней для free-тарифа, 1 год для paid-тарифов (потом автоудаление)</li>
          <li>Результаты проверки кешируются по sha256 файла 30 дней — повторная загрузка того же файла даёт тот же результат мгновенно</li>
          <li>Пользовательские PDF <b>не индексируются</b> в общий поисковый корпус автоматически. Новые статьи попадают в корпус только после публикации</li>
          <li>Доступ к PDF загруженной рукописи — только автор и администраторы. URL скачивания требует авторизации</li>
        </ul>
      </Section>

      <Section icon={<Info className="w-5 h-5 text-blue-600" />} title="Обжалование">
        <p className="text-sm">
          Если вы считаете, что результат ошибочный — откройте тикет через <Link to="/tickets" className="text-primary hover:underline">систему поддержки</Link>, приложив: номер проверки (file_sha256 из отчёта), ссылку на оригинал источника, объяснение. Админ пересмотрит вручную в течение 3 рабочих дней.
        </p>
      </Section>

      <div className="mt-10 p-4 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground">
        Версия формулы: <b>v2.0</b> · Корпус: <b>2026-04-21</b> · Модель эмбеддингов: <b>multilingual-e5-small</b><br />
        Политика актуальна на 21 апреля 2026 г. Изменения в методологии (смена модели, обновление формулы) будут отражены инкрементом версии.
      </div>
    </div>
  )
}

function Section({ icon, title, children }) {
  return (
    <section className="mb-6">
      <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
        {icon} {title}
      </h2>
      <div className="text-foreground/90 leading-relaxed">{children}</div>
    </section>
  )
}
