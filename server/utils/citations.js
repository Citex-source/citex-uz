/**
 * Citation formatters — route Article → CanonicalMetadata → format-specific string.
 *
 * Canonical schema is the single source of truth. All formatters read from it
 * (never from the raw Article record), so adding a new format means one new
 * adapter, not six new heuristics duplicated across files.
 *
 * Supported formats:
 *   - gost71      ГОСТ 7.1-2003        "Библиографическое описание" (каталожное)
 *   - gost705     ГОСТ Р 7.0.5-2008    "Библиографическая ссылка" (в списке литературы)
 *   - apa         APA 7
 *   - mla         MLA 9
 *   - bibtex      BibTeX (для менеджеров ссылок)
 *   - ris         RIS (EndNote/Zotero/Mendeley)
 *
 * Article input may be flat-record or Sequelize .toJSON(). Authors may be
 * strings or {name, affiliation?, email?} objects.
 */

// ─── Canonical metadata schema ───────────────────────────────────

/**
 * @typedef {Object} CanonicalAuthor
 * @property {string} last      фамилия / last name
 * @property {string} first     имя (либо полное, либо инициалы "И.И.")
 * @property {string} rawName   исходная строка — для форматов, которым нужна
 */

/**
 * @typedef {Object} CanonicalMetadata
 * @property {string} title          основное заглавие
 * @property {CanonicalAuthor[]} authors
 * @property {string} journalName    название журнала / сборника / изд-ва
 * @property {string} year
 * @property {string} volume
 * @property {string} issue          номер (выпуск)
 * @property {string} pages          "123-145" или "e01234"
 * @property {string} doi            без "https://doi.org/" префикса
 * @property {string} issn
 * @property {string} isbn
 * @property {string} url            ссылка, если DOI нет
 * @property {string} publisher
 * @property {string} city
 * @property {string} language       "ru" | "en" | "uz" | ...
 * @property {string} type           "article" | "book" | "chapter" | "preprint"
 * @property {string} internalId     InLibrary id для ссылки "Карточка"
 */

function pickYear(article) {
  if (!article.publishedAt) return ''
  try { return String(new Date(article.publishedAt).getFullYear()) } catch { return '' }
}

function pickJournal(article) {
  if (article.journal?.name) return article.journal.name
  return article.journalName || ''
}

function splitLastFirst(fullName) {
  // Heuristics:
  //   "Last, First"          → comma separator, explicit
  //   "И.И. Петров"          → initials at start, Russian ordering
  //   "Петров И.И."          → surname first + trailing initials, Russian ordering
  //   "Петров Иван Иванович" → cyrillic 2-3 tokens, surname-first Russian ordering
  //   "Ivan Petrov"          → latin given-first Western ordering → last = Petrov
  //   "Petrov I."            → surname + initials (Latin), Russian scientific style
  const s = String(fullName || '').trim().replace(/\s+/g, ' ')
  if (!s) return { last: '', first: '' }
  if (s.includes(',')) {
    const [last, ...rest] = s.split(',')
    return { last: last.trim(), first: rest.join(',').trim() }
  }
  const parts = s.split(' ')
  if (parts.length === 1) return { last: parts[0], first: '' }

  const isCyrillic = /[А-Яа-яЁё]/.test(s)
  const first = parts[0]
  const last = parts[parts.length - 1]
  const firstIsInitials = /^[А-ЯA-Z]\.?[А-ЯA-Z]?\.?$/.test(first)
  const lastIsInitials = /^[А-ЯA-Z]\.?[А-ЯA-Z]?\.?$/.test(last)

  if (firstIsInitials) return { last: parts.slice(1).join(' '), first }
  if (lastIsInitials) return { last: parts.slice(0, -1).join(' '), first: last }
  if (isCyrillic) return { last: first, first: parts.slice(1).join(' ') }
  return { last, first: parts.slice(0, -1).join(' ') }
}

function toInitials(firstName) {
  if (!firstName) return ''
  return firstName.split(/\s+/).filter(Boolean)
    .map(p => p.replace(/\./g, ''))
    .map(p => (p[0] || '').toUpperCase() + '.')
    .join(' ')
}

/** Turn an Article record into CanonicalMetadata.
 *  Every formatter below reads from here — never from the raw article. */
export function buildCanonicalMetadata(article) {
  const rawAuthors = article.authors || []
  const authors = (Array.isArray(rawAuthors) ? rawAuthors : []).map(a => {
    const raw = typeof a === 'string' ? a : (a?.name || '')
    const { last, first } = splitLastFirst(raw)
    return { last, first, rawName: raw }
  }).filter(a => a.last || a.first)

  return {
    title: String(article.title || '').trim(),
    authors,
    journalName: pickJournal(article),
    year: pickYear(article),
    volume: String(article.volume || '').trim(),
    issue: String(article.issue || article.number || '').trim(),
    pages: String(article.pages || '').trim(),
    doi: String(article.doi || '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim(),
    issn: String(article.issn || '').trim(),
    isbn: String(article.isbn || '').trim(),
    url: String(article.url || '').trim(),
    publisher: String(article.publisher || '').trim(),
    city: String(article.city || '').trim(),
    language: String(article.language || 'ru').trim().toLowerCase(),
    type: String(article.type || (pickJournal(article) ? 'article' : 'misc')).toLowerCase(),
    internalId: article.id ?? null,
  }
}

// ─── BibTeX ────────────────────────────────────────────────

// Minimal Cyrillic → Latin transliteration so BibTeX keys stay ASCII
// (most reference managers choke on non-ASCII keys).
const TRANSLIT = {
  'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z',
  'и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r',
  'с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch',
  'ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
}
function translit(s) {
  return String(s || '').toLowerCase().split('').map(c => TRANSLIT[c] ?? c).join('')
}

function bibKey(meta) {
  const base = translit(meta.authors[0]?.last || 'anonymous').replace(/[^a-z0-9]/g, '') || 'anon'
  const title1 = translit((meta.title || '').split(/\s+/).find(w => w.length >= 4) || 'work')
  const keyword = title1.replace(/[^a-z0-9]/g, '') || 'work'
  const key = `${base}${meta.year}${keyword}`.slice(0, 40)
  return key || `ref${meta.internalId || ''}`
}

function escapeBibTeX(s) {
  return String(s || '').replace(/[{}\\]/g, '\\$&').replace(/&/g, '\\&')
}

function formatBibTeX(meta) {
  const authorStr = meta.authors.map(a => a.first ? `${a.last}, ${a.first}` : a.last).join(' and ')
  const entryType = meta.type === 'book' ? 'book' : meta.journalName ? 'article' : 'misc'
  const fields = []
  if (meta.title) fields.push(`  title = {${escapeBibTeX(meta.title)}}`)
  if (authorStr) fields.push(`  author = {${escapeBibTeX(authorStr)}}`)
  if (meta.journalName) fields.push(`  journal = {${escapeBibTeX(meta.journalName)}}`)
  if (meta.year) fields.push(`  year = {${meta.year}}`)
  if (meta.volume) fields.push(`  volume = {${escapeBibTeX(meta.volume)}}`)
  if (meta.issue) fields.push(`  number = {${escapeBibTeX(meta.issue)}}`)
  if (meta.pages) fields.push(`  pages = {${escapeBibTeX(meta.pages)}}`)
  if (meta.doi) fields.push(`  doi = {${escapeBibTeX(meta.doi)}}`)
  if (meta.issn) fields.push(`  issn = {${escapeBibTeX(meta.issn)}}`)
  if (meta.isbn) fields.push(`  isbn = {${escapeBibTeX(meta.isbn)}}`)
  if (meta.publisher) fields.push(`  publisher = {${escapeBibTeX(meta.publisher)}}`)
  return `@${entryType}{${bibKey(meta)},\n${fields.join(',\n')}\n}\n`
}

// ─── RIS (EndNote / Zotero / Mendeley) ─────────────────────

function formatRIS(meta) {
  const lines = []
  const tag = meta.type === 'book' ? 'BOOK' : meta.journalName ? 'JOUR' : 'GEN'
  lines.push(`TY  - ${tag}`)
  if (meta.title) lines.push(`TI  - ${meta.title}`)
  for (const a of meta.authors) {
    lines.push(`AU  - ${a.first ? `${a.last}, ${a.first}` : a.last}`)
  }
  if (meta.year) lines.push(`PY  - ${meta.year}`)
  if (meta.journalName) lines.push(`JO  - ${meta.journalName}`)
  if (meta.volume) lines.push(`VL  - ${meta.volume}`)
  if (meta.issue) lines.push(`IS  - ${meta.issue}`)
  if (meta.pages) lines.push(`SP  - ${meta.pages}`)
  if (meta.doi) lines.push(`DO  - ${meta.doi}`)
  if (meta.issn) lines.push(`SN  - ${meta.issn}`)
  if (meta.isbn) lines.push(`SN  - ${meta.isbn}`)
  if (meta.publisher) lines.push(`PB  - ${meta.publisher}`)
  if (meta.url) lines.push(`UR  - ${meta.url}`)
  lines.push('ER  - ')
  return lines.join('\n') + '\n'
}

// ─── APA 7 ─────────────────────────────────────────────────

function formatAPA(meta) {
  const authorList = meta.authors.map(a => `${a.last}, ${toInitials(a.first)}`)
  let authorStr = ''
  if (authorList.length === 1) authorStr = authorList[0]
  else if (authorList.length === 2) authorStr = authorList.join(', & ')
  else if (authorList.length >= 3 && authorList.length <= 20) {
    authorStr = authorList.slice(0, -1).join(', ') + ', & ' + authorList[authorList.length - 1]
  } else if (authorList.length > 20) {
    authorStr = authorList.slice(0, 19).join(', ') + ', … ' + authorList[authorList.length - 1]
  }
  const year = meta.year || 'n.d.'

  let line = ''
  if (authorStr) line += `${authorStr} (${year}). `
  else line += `(${year}). `
  line += `${meta.title}. `
  if (meta.journalName) {
    line += `*${meta.journalName}*`
    if (meta.volume) line += `, ${meta.volume}`
    if (meta.issue) line += `(${meta.issue})`
    if (meta.pages) line += `, ${meta.pages}`
    line += '. '
  }
  if (meta.doi) line += `https://doi.org/${meta.doi}`
  else if (meta.url) line += meta.url
  return line.trim()
}

// ─── MLA 9 ─────────────────────────────────────────────────

function formatMLA(meta) {
  let authorStr = ''
  if (meta.authors.length === 1) {
    const a = meta.authors[0]
    authorStr = a.first ? `${a.last}, ${a.first}` : a.last
  } else if (meta.authors.length === 2) {
    const a0 = meta.authors[0], a1 = meta.authors[1]
    authorStr = `${a0.last}, ${a0.first}, and ${a1.first} ${a1.last}`.trim()
  } else if (meta.authors.length >= 3) {
    const a = meta.authors[0]
    authorStr = `${a.last}, ${a.first}, et al`.trim()
  }
  const parts = []
  if (authorStr) parts.push(authorStr + '.')
  if (meta.title) parts.push(`"${meta.title}."`)
  if (meta.journalName) {
    let j = `*${meta.journalName}*`
    const tail = []
    if (meta.volume) tail.push(`vol. ${meta.volume}`)
    if (meta.issue) tail.push(`no. ${meta.issue}`)
    if (meta.year) tail.push(meta.year)
    if (meta.pages) tail.push(`pp. ${meta.pages}`)
    if (tail.length) j += ', ' + tail.join(', ')
    j += '.'
    parts.push(j)
  } else if (meta.year) parts.push(`${meta.year}.`)
  if (meta.doi) parts.push(`doi:${meta.doi}.`)
  return parts.join(' ')
}

// ─── ГОСТ 7.1-2003 "Библиографическое описание" (каталожное, более формальное) ─
// Пример: Петров, И. И. Заглавие работы : вид издания / И. И. Петров. — Москва :
//         Наука, 2023. — Т. 5, № 2. — С. 100—120. — ISSN 1234-5678. — DOI: 10.xxx.
function formatGOST71(meta) {
  const first = meta.authors[0]
  const leadAuthor = first
    ? (first.first ? `${first.last}, ${toInitials(first.first)}` : first.last)
    : ''

  const allAuthors = meta.authors.slice(0, 4).map(a => a.first ? `${toInitials(a.first)} ${a.last}` : a.last).join(', ')
  const etAl = meta.authors.length > 4 ? ' [и др.]' : ''

  const parts = []
  if (leadAuthor) parts.push(`${leadAuthor.replace(/\.$/, '')}`)
  if (meta.title) {
    let t = meta.title
    if (allAuthors) t += ` / ${allAuthors}${etAl}`
    parts.push(t + '.')
  }
  if (meta.city || meta.publisher || meta.year) {
    const imp = []
    if (meta.city) imp.push(meta.city)
    if (meta.publisher) imp.push(meta.publisher)
    if (meta.year) imp.push(meta.year)
    parts.push('— ' + imp.join(' : ') + '.')
  }
  if (meta.journalName && !meta.publisher) {
    parts.push(`— ${meta.journalName}.`)
  }
  const tail = []
  if (meta.volume) tail.push(`Т. ${meta.volume}`)
  if (meta.issue) tail.push(`№ ${meta.issue}`)
  if (tail.length) parts.push('— ' + tail.join(', ') + '.')
  if (meta.pages) parts.push(`— С. ${meta.pages}.`)
  if (meta.issn) parts.push(`— ISSN ${meta.issn}.`)
  if (meta.isbn) parts.push(`— ISBN ${meta.isbn}.`)
  if (meta.doi) parts.push(`— DOI: ${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ─── ГОСТ Р 7.0.5-2008 "Библиографическая ссылка" (в списке литературы) ───
// Пример: Петров И.И., Иванов В.В. Заглавие работы // Журнал. 2023. Т. 5. № 2.
//         С. 100–120. DOI: 10.xxx.
function formatGOST705(meta) {
  const authorStr = meta.authors.slice(0, 3).map(a =>
    a.first ? `${a.last} ${toInitials(a.first)}` : a.last
  ).join(', ') + (meta.authors.length > 3 ? ' и др.' : '')

  const parts = []
  if (authorStr) parts.push(authorStr)
  if (meta.title) parts.push(meta.title + (meta.journalName ? ' //' : '.'))
  if (meta.journalName) parts.push(meta.journalName + '.')
  const tail = []
  if (meta.year) tail.push(meta.year + '.')
  if (meta.volume) tail.push(`Т. ${meta.volume}.`)
  if (meta.issue) tail.push(`№ ${meta.issue}.`)
  if (meta.pages) tail.push(`С. ${meta.pages}.`)
  if (tail.length) parts.push(tail.join(' '))
  if (meta.doi) parts.push(`DOI: ${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ─── Chicago (Notes & Bibliography, "bibliography" style, 17th ed.) ──────────
// Pattern: Last, First, and First Last. "Title." Journal Name vol., no. issue (Year): pages. https://doi.org/...
function formatChicago(meta) {
  const formatAuthor = (a, i) => {
    if (i === 0) return a.first ? `${a.last}, ${a.first}` : a.last
    return a.first ? `${a.first} ${a.last}` : a.last
  }
  const authorStr = meta.authors.length === 0 ? ''
    : meta.authors.length === 1 ? formatAuthor(meta.authors[0], 0)
    : meta.authors.length <= 3
      ? meta.authors.map(formatAuthor).slice(0, -1).join(', ') + ', and ' + formatAuthor(meta.authors[meta.authors.length - 1], 1)
      : formatAuthor(meta.authors[0], 0) + ' et al.'

  const parts = []
  if (authorStr) parts.push(authorStr + '.')
  if (meta.title) parts.push(`"${meta.title}."`)
  if (meta.journalName) {
    let j = meta.journalName
    const vi = []
    if (meta.volume) vi.push(meta.volume)
    if (meta.issue) vi.push(`no. ${meta.issue}`)
    if (vi.length) j += ` ${vi.join(', ')}`
    if (meta.year) j += ` (${meta.year})`
    if (meta.pages) j += `: ${meta.pages}`
    parts.push(j + '.')
  } else if (meta.year) parts.push(`${meta.year}.`)
  if (meta.doi) parts.push(`https://doi.org/${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ─── Vancouver (ICMJE, биомедицина) ───────────────────────────────────────────
// Pattern: 1. AuthorAB, SecondCD. Title. JournalAbbr. Year;Volume(Issue):pages. doi:...
function formatVancouver(meta) {
  const auth = meta.authors.slice(0, 6).map(a => {
    const initials = a.first ? a.first.replace(/[.\s-]/g, '').slice(0, 2).toUpperCase() : ''
    return `${a.last}${initials ? ' ' + initials : ''}`
  }).join(', ') + (meta.authors.length > 6 ? ', et al' : '')

  const parts = []
  if (auth) parts.push(auth + '.')
  if (meta.title) parts.push(meta.title + '.')
  if (meta.journalName) {
    let j = meta.journalName + '.'
    if (meta.year) j += ` ${meta.year}`
    if (meta.volume) j += `;${meta.volume}`
    if (meta.issue) j += `(${meta.issue})`
    if (meta.pages) j += `:${meta.pages}`
    j += '.'
    parts.push(j)
  } else if (meta.year) parts.push(meta.year + '.')
  if (meta.doi) parts.push(`doi:${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ─── IEEE (numbered list, engineering) ────────────────────────────────────────
// Pattern: A. B. Author, C. D. Coauthor, and E. F. Third, "Title," Journal Name,
//          vol. X, no. Y, pp. A-B, Month Year, doi: 10.xxx.
function formatIEEE(meta) {
  const formatA = (a) => {
    const inits = a.first ? a.first.split(/[\s.-]+/).filter(Boolean).map(w => w[0].toUpperCase() + '.').join(' ') : ''
    return inits ? `${inits} ${a.last}` : a.last
  }
  const list = meta.authors.slice(0, 6).map(formatA)
  let authStr = ''
  if (list.length === 1) authStr = list[0]
  else if (list.length === 2) authStr = list.join(' and ')
  else if (list.length >= 3) authStr = list.slice(0, -1).join(', ') + ', and ' + list[list.length - 1]
  if (meta.authors.length > 6) authStr += ', et al.'

  const parts = []
  if (authStr) parts.push(authStr + ',')
  if (meta.title) parts.push(`"${meta.title},"`)
  if (meta.journalName) parts.push(meta.journalName + ',')
  if (meta.volume) parts.push(`vol. ${meta.volume},`)
  if (meta.issue) parts.push(`no. ${meta.issue},`)
  if (meta.pages) parts.push(`pp. ${meta.pages},`)
  if (meta.year) parts.push(meta.year + (meta.doi ? ',' : '.'))
  if (meta.doi) parts.push(`doi: ${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').replace(/,\.$/, '.').trim()
}

// ─── Harvard (Author-Date, UK style) ──────────────────────────────────────────
// Pattern: Author, A. and Second, B. (Year) 'Title', Journal, Volume(Issue), pp. pages. doi: ...
function formatHarvard(meta) {
  const formatA = (a, i) => {
    const inits = a.first ? a.first.split(/[\s.-]+/).filter(Boolean).map(w => w[0].toUpperCase() + '.').join('') : ''
    if (i === 0) return inits ? `${a.last}, ${inits}` : a.last
    return inits ? `${a.last}, ${inits}` : a.last
  }
  const list = meta.authors.slice(0, 4).map(formatA)
  let authStr = ''
  if (list.length === 1) authStr = list[0]
  else if (list.length === 2) authStr = list.join(' and ')
  else if (list.length >= 3) authStr = list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]
  if (meta.authors.length > 4) authStr = list[0] + ' et al.'

  const parts = []
  if (authStr) parts.push(authStr)
  if (meta.year) parts.push(`(${meta.year})`)
  if (meta.title) parts.push(`'${meta.title}',`)
  if (meta.journalName) parts.push(`${meta.journalName},`)
  const tail = []
  if (meta.volume) tail.push(meta.volume + (meta.issue ? `(${meta.issue})` : ''))
  if (meta.pages) tail.push('pp. ' + meta.pages)
  if (tail.length) parts.push(tail.join(', ') + '.')
  if (meta.doi) parts.push(`doi: ${meta.doi}.`)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ─── Dispatcher ────────────────────────────────────────────

const FORMATTERS = {
  bibtex:    { fn: formatBibTeX,   mime: 'application/x-bibtex; charset=utf-8',              ext: 'bib' },
  ris:       { fn: formatRIS,      mime: 'application/x-research-info-systems; charset=utf-8', ext: 'ris' },
  apa:       { fn: formatAPA,      mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  mla:       { fn: formatMLA,      mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  chicago:   { fn: formatChicago,  mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  vancouver: { fn: formatVancouver,mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  ieee:      { fn: formatIEEE,     mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  harvard:   { fn: formatHarvard,  mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  gost71:    { fn: formatGOST71,   mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
  gost705:   { fn: formatGOST705,  mime: 'text/plain; charset=utf-8',                         ext: 'txt' },
}

// Legacy alias: "gost" → ГОСТ Р 7.0.5-2008 (most common use case: list of
// references at end of paper). Keep until UI migrates.
FORMATTERS.gost = FORMATTERS.gost705

export function formatCitation(article, format) {
  const key = String(format || '').toLowerCase()
  const f = FORMATTERS[key]
  if (!f) return null
  const meta = buildCanonicalMetadata(article)
  return { mime: f.mime, ext: f.ext, text: f.fn(meta) }
}

// Back-compat named exports (used in articles.js directly)
export const toBibTeX  = (a) => formatBibTeX(buildCanonicalMetadata(a))
export const toRIS     = (a) => formatRIS(buildCanonicalMetadata(a))
export const toAPA     = (a) => formatAPA(buildCanonicalMetadata(a))
export const toMLA     = (a) => formatMLA(buildCanonicalMetadata(a))
export const toGOST    = (a) => formatGOST705(buildCanonicalMetadata(a))
export const toGOST71  = (a) => formatGOST71(buildCanonicalMetadata(a))
export const toGOST705 = (a) => formatGOST705(buildCanonicalMetadata(a))

export const toChicago   = (a) => formatChicago(buildCanonicalMetadata(a))
export const toVancouver = (a) => formatVancouver(buildCanonicalMetadata(a))
export const toIEEE      = (a) => formatIEEE(buildCanonicalMetadata(a))
export const toHarvard   = (a) => formatHarvard(buildCanonicalMetadata(a))

// 'gost' kept as back-compat alias for old UI callers (= gost705).
export const CITATION_FORMATS = [
  'bibtex', 'ris', 'apa', 'mla', 'chicago', 'vancouver', 'ieee', 'harvard',
  'gost', 'gost71', 'gost705',
]
