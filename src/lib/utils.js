export function cn(...inputs) {
  return inputs.filter(Boolean).join(' ')
}

export function formatNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')
}

export function getArticleThumb(article) {
  if (article.coverImage) return article.coverImage
  if (article.pdfUrl) return article.pdfUrl.replace(/\.pdf$/, '001.jpg')
  return ''
}
