import { useEffect } from 'react'

function setMeta(name, content) {
  if (!content) return
  let el = document.querySelector(`meta[name="${name}"]`) || document.querySelector(`meta[property="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    if (name.startsWith('og:')) {
      el.setAttribute('property', name)
    } else {
      el.setAttribute('name', name)
    }
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

export default function useDocumentMeta({ title, description, keywords, ogTitle, ogDescription, ogType, ogUrl }) {
  useEffect(() => {
    const prevTitle = document.title
    if (title) document.title = `${title} | CiteX`
    if (description) setMeta('description', description)
    if (keywords) setMeta('keywords', keywords)
    if (ogTitle || title) setMeta('og:title', ogTitle || title)
    if (ogDescription || description) setMeta('og:description', ogDescription || description)
    if (ogType) setMeta('og:type', ogType)
    if (ogUrl) setMeta('og:url', ogUrl)

    return () => {
      document.title = prevTitle
    }
  }, [title, description, keywords, ogTitle, ogDescription, ogType, ogUrl])
}
