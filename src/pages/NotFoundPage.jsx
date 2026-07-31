import { useEffect } from 'react'
import { useI18n } from '../i18n/index'

export default function NotFoundPage() {
  const { t } = useI18n()

  useEffect(() => {
    document.title = '404 | CiteX'
    return () => { document.title = 'CiteX' }
  }, [])

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <p className="text-8xl font-extrabold text-muted-foreground">404</p>
      <h1 className="text-2xl font-bold text-foreground mt-2">{t('404.title')}</h1>
      <p className="text-muted-foreground mt-2 mb-6">{t('404.subtitle')}</p>
      <a href="/" className="px-6 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-dark transition-colors">
        {t('404.home')}
      </a>
    </div>
  )
}
