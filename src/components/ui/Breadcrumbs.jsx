import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'
import { useI18n, pick } from '../../i18n/index'
import { BRAND } from '../../config/brand'

export function Breadcrumbs({ items }) {
  const { lang } = useI18n()

  useEffect(() => {
    const schema = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": pick(lang, "Главная", "Bosh sahifa", "Home"), "item": BRAND.origin },
        ...items.map((item, i) => ({
          "@type": "ListItem",
          "position": i + 2,
          "name": item.label,
          ...(item.to ? { "item": `${BRAND.origin}${item.to}` } : {})
        }))
      ]
    }
    let script = document.getElementById('breadcrumb-jsonld')
    if (!script) {
      script = document.createElement('script')
      script.id = 'breadcrumb-jsonld'
      script.type = 'application/ld+json'
      document.head.appendChild(script)
    }
    script.textContent = JSON.stringify(schema)
    return () => { script.remove() }
  }, [items, lang])

  return (
    <nav aria-label="breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4 flex-wrap">
      <Link to="/" className="flex items-center gap-1 hover:text-primary transition-colors">
        <Home className="w-3.5 h-3.5" />
        <span>{pick(lang, 'Главная', 'Bosh sahifa', 'Home')}</span>
      </Link>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <ChevronRight className="w-3 h-3" />
          {item.to ? (
            <Link to={item.to} className="hover:text-primary transition-colors">{item.label}</Link>
          ) : (
            <span className="text-foreground font-medium truncate max-w-[200px]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
