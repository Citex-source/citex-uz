import xss from 'xss'

const xssOptions = {
  whiteList: {},       // strip all HTML tags
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
}

// Strip all HTML from a string (for titles, names, etc.)
export function sanitizeText(str) {
  if (!str || typeof str !== 'string') return str
  return xss(str, xssOptions).trim()
}

// Allow safe HTML (for blog content, article body)
export function sanitizeHtml(str) {
  if (!str || typeof str !== 'string') return str
  return xss(str) // default xss() allows safe tags like p, b, i, a, img
}

// Validate URL - only allow http/https
export function isValidUrl(url) {
  if (!url) return true
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}
