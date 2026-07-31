import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Loader2, FileQuestion } from 'lucide-react'

import DOMPurify from 'dompurify'

import { pagesApi } from '../lib/api'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'

// Публичная CMS-страница, создаётся в админке (/admin/pages) и открывается
// по адресу /page/:slug. Префикс /page уже в nginx route-allowlist.
export default function CmsPage() {
  const { slug } = useParams()
  const { lang } = useI18n()
  const isUz = lang === 'uz'
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    setLoading(true)
    setNotFound(false)
    pagesApi.get(slug)
      .then((r) => setPage(r.data))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false))
  }, [slug])

  useDocumentMeta({
    title: page?.seo?.metaTitle || page?.title || 'CiteX',
    description: page?.seo?.metaDescription || '',
  })

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    )
  }

  if (notFound || !page) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <FileQuestion className="w-14 h-14 text-muted-foreground/40 mb-4" />
        <h1 className="text-2xl font-bold text-foreground mb-2">
          {pick(lang, 'Страница не найдена', 'Sahifa topilmadi', 'Page not found')}
        </h1>
        <p className="text-muted-foreground text-sm mb-6">
          {pick(lang, 'Такой страницы не существует или она была удалена.', 'Bunday sahifa mavjud emas yoki olib tashlangan.', 'No such page exists or it has been removed.')}
        </p>
        <Link to="/" className="text-primary hover:underline text-sm">
          {pick(lang, 'Вернуться на главную', 'Bosh sahifaga qaytish', 'Back to home')}
        </Link>
      </div>
    )
  }

  const body = (isUz && page.contentUz) ? page.contentUz : page.content

  return (
    <div className="bg-background py-10 sm:py-14">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-6">{page.title}</h1>
        <article
          className="prose prose-slate max-w-none dark:prose-invert prose-headings:text-foreground prose-p:text-muted-foreground prose-a:text-primary"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(body || '') }}
        />
      </div>
    </div>
  )
}
