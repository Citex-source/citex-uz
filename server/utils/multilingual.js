/**
 * Multilingual content helpers — detect & split text by language.
 *
 * Корпус inLibrary: статьи могут быть моноязычными (~78%) или содержать
 * abstract на нескольких языках в одном поле (~22%). Этот модуль:
 *   1) detectLanguage(text)         — uz-cyr / uz-lat / ru / en / unknown
 *   2) splitMultilingual(text)      — {uz, ru, en} — разбивает abstract на блоки
 *   3) enrichArticleWithLanguages(article)  — обогащает API ответ:
 *      title:    {uz?, ru?, en?, _primary}
 *      abstract: {uz?, ru?, en?, _primary}
 *      language_primary: 'uz' | 'ru' | 'en'
 *      multilingual_available: true if ≥2 langs detected
 *
 * Простой character/suffix-based детектор быстрее langdetect (которая
 * к тому же путает UZ с болгарским/тагальским).
 */

// ── Language detection ──────────────────────────────────────────────────────
// Узбекская кириллица содержит ў ҳ ғ қ
const UZ_CYR_CHARS = /[ўҳғқ]/
// Узбекская латиница: o' и ʻ + типичные суффиксы UZ-lat
const UZ_LAT_MARKERS = /(o['ʻʼ]|g['ʻʼ]|sh|ch|ng)/i
const UZ_LAT_SUFFIX = /(\bning\b|\blarni?\b|\bdir\b|\bida\b|\bdek\b|\btahlil\b|\busul\b|\bmaqola\b|\bushbu\b|\btadqiqot\b|\b(ish|gan|dan|ga|ni|ki)\b)/i

const RU_CYRILLIC = /[а-яё]/i
const RU_SUFFIX = /(\b(ние|ация|ость|ение|еский|ского|тельный|тельная|нный|ванный|ческий|ического)\b|\b(этот|этой|это|который|однако|таким образом|поэтому|вместе с тем|данный)\b)/i
const RU_NO_UZ_CYR = (text) => RU_CYRILLIC.test(text) && !UZ_CYR_CHARS.test(text)

const EN_LATIN = /[a-z]/i
const EN_SUFFIX = /\b(the|and|of|in|to|is|are|with|that|this|which|study|research|article|abstract|method|result)\b/i


/**
 * Detect language of a text fragment.
 * Возвращает язык с наибольшим score'ом (доля символов/маркеров).
 * Это решает кейс «UZ-lat title с 1-2 кириллическими словами» —
 * detector не возвращает 'ru' из-за пары кириллических букв.
 *
 * Returns: 'uz-cyr' | 'uz-lat' | 'ru' | 'en' | 'unknown'
 */
function detectLanguage(text) {
  if (!text || typeof text !== 'string' || text.length < 10) return 'unknown'
  const t = text.slice(0, 2000)
  const lower = t.toLowerCase()

  // Считаем символы каждого класса
  let uzCyrChars = 0  // ў/ҳ/ғ/қ
  let cyrChars = 0    // вся кириллица
  let latChars = 0    // вся латиница
  for (const ch of t) {
    if (/[ўҳғқ]/.test(ch)) uzCyrChars++
    else if (/[а-яёА-ЯЁ]/.test(ch)) cyrChars++
    else if (/[a-zA-Z]/.test(ch)) latChars++
  }

  const uzLatMarks = (lower.match(/(o['ʻʼ]|g['ʻʼ]|sh|ch|ng)/g) || []).length
  const uzLatSuffMatches = (lower.match(UZ_LAT_SUFFIX) || []).length
  const ruSuffMatches = (lower.match(RU_SUFFIX) || []).length
  const enSuffMatches = (lower.match(EN_SUFFIX) || []).length

  // Скоринг
  // uz-cyr: hard signal от ў/ҳ/ғ/қ — даже 1 символ много значит для коротких title
  // ru:     cyrillic без uz-cyr-маркеров
  // uz-lat: latin + uz-suffixes / o'-маркеры доминируют
  // en:     latin + en-suffixes доминируют
  const scores = {
    'uz-cyr': uzCyrChars * 8 + (uzCyrChars > 0 ? 5 : 0),  // bonus за факт наличия
    'ru':     cyrChars + ruSuffMatches * 5,
    'uz-lat': latChars * 0.3 + uzLatMarks * 2 + uzLatSuffMatches * 4,
    'en':     latChars * 0.3 + enSuffMatches * 4,
  }

  // Если есть UZ-cyr маркеры — это безусловно uz-cyr (даже если кириллицы много —
  // потому что ў/ҳ/ғ/қ не используются в RU)
  if (uzCyrChars >= 1 && cyrChars > 0) {
    return 'uz-cyr'
  }

  // Если кириллицы НЕТ uz-маркеров — это RU
  if (cyrChars > 0 && uzCyrChars === 0 && latChars < cyrChars * 0.3) {
    return 'ru'
  }

  // Латиница — uz-lat vs en
  if (latChars > 0 && cyrChars < 5) {
    if (scores['uz-lat'] > scores['en']) return 'uz-lat'
    if (scores['en'] > 0) return 'en'
    return 'unknown'
  }

  // Mixed — выбираем максимум
  let best = 'unknown'
  let bestScore = 0
  for (const [lang, sc] of Object.entries(scores)) {
    if (sc > bestScore) { bestScore = sc; best = lang }
  }
  return bestScore > 2 ? best : 'unknown'
}


/**
 * Normalize uz-cyr/uz-lat → 'uz' для удобного использования
 */
function normalizeLang(lang) {
  if (lang === 'uz-cyr' || lang === 'uz-lat') return 'uz'
  return lang
}


/**
 * Split multilingual abstract into per-language chunks.
 * Strategy: разбиваем на параграфы/предложения, для каждого детектим язык,
 * группируем последовательные одного языка в блоки, склеиваем по языкам.
 *
 * Returns: { uz?: string, ru?: string, en?: string, _primary: lang, _multilingual: bool }
 */
function splitMultilingual(text) {
  if (!text || typeof text !== 'string') return { _primary: 'unknown', _multilingual: false }
  const cleaned = text.replace(/<\/?p>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').trim()

  // Сначала пробуем разбить по двойным переводам строк (параграфы)
  let chunks = cleaned.split(/\n{2,}|\n\s*\n/).map(c => c.trim()).filter(c => c.length > 50)
  if (chunks.length < 2) {
    // не получилось — разбиваем по предложениям
    chunks = cleaned.split(/(?<=[.!?])\s+(?=[A-ZА-ЯЎҲҒҚЁ])/u).map(c => c.trim()).filter(c => c.length > 30)
  }
  if (chunks.length === 0) chunks = [cleaned]

  // Группируем последовательные с одинаковым языком
  const blocks = []
  let current = null
  for (const chunk of chunks) {
    const lang = normalizeLang(detectLanguage(chunk))
    if (current && current.lang === lang) {
      current.text += ' ' + chunk
    } else {
      if (current) blocks.push(current)
      current = { lang, text: chunk }
    }
  }
  if (current) blocks.push(current)

  // Объединяем блоки по языкам (максимум 1 блок на язык — длиннейший)
  const byLang = {}
  for (const b of blocks) {
    if (b.lang === 'unknown') continue
    if (!byLang[b.lang] || b.text.length > byLang[b.lang].length) {
      byLang[b.lang] = b.text
    }
  }

  // Primary — самый длинный блок (или язык первого блока если ничего не определилось)
  let primary = 'unknown'
  let maxLen = 0
  for (const [lang, t] of Object.entries(byLang)) {
    if (t.length > maxLen) { maxLen = t.length; primary = lang }
  }
  if (primary === 'unknown') {
    primary = normalizeLang(detectLanguage(cleaned))
  }

  const result = { _primary: primary, _multilingual: Object.keys(byLang).length >= 2 }
  for (const [lang, t] of Object.entries(byLang)) result[lang] = t.trim()
  // Если detector не нашёл ни одного языка — кладём весь текст под primary
  if (!result._multilingual && primary !== 'unknown' && !result[primary]) {
    result[primary] = cleaned
  }
  return result
}


/**
 * Обогащает article-объект полями title/abstract по языкам.
 * Не меняет существующие поля — добавляет рядом:
 *   article.title_by_lang     = { uz?, ru?, en? }  (если detected; иначе пустой)
 *   article.abstract_by_lang  = { uz?, ru?, en? }
 *   article.language_primary  = 'uz' | 'ru' | 'en'
 *   article.languages_detected = ['uz','ru'] etc
 *   article.multilingual_available = bool
 */
function enrichArticleWithLanguages(article) {
  if (!article) return article
  const title = article.title || ''
  const abstract = article.abstract || ''

  const titleLang = normalizeLang(detectLanguage(title))
  const abstractSplit = splitMultilingual(abstract)

  // title — обычно 1 язык (короткий)
  const titleByLang = {}
  if (titleLang !== 'unknown') titleByLang[titleLang] = title

  // abstract из split
  const abstractByLang = {}
  for (const k of ['uz', 'ru', 'en']) {
    if (abstractSplit[k]) abstractByLang[k] = abstractSplit[k]
  }

  // primary — для abstract преимущество, fallback на title
  const primary = abstractSplit._primary !== 'unknown'
    ? abstractSplit._primary
    : (titleLang !== 'unknown' ? titleLang : 'uz')

  const detected = new Set([
    ...Object.keys(titleByLang),
    ...Object.keys(abstractByLang),
  ])

  return {
    ...article,
    title_by_lang: titleByLang,
    abstract_by_lang: abstractByLang,
    language_primary: primary,
    languages_detected: [...detected],
    multilingual_available: abstractSplit._multilingual || detected.size >= 2,
  }
}

export { detectLanguage, normalizeLang, splitMultilingual, enrichArticleWithLanguages }
