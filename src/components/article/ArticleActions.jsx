import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Copy, Check, BookOpen, Download, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button'
import { useAuth } from '../../context/AuthContext'
import { useI18n } from '../../i18n'
import { canDo } from '../../utils/permissions'

function formatCitation(article, t) {
  if (!article) return ''
  const authorStr = article.authors?.length
    ? article.authors.map((a) => a.name).join(', ')
    : t('article.unknownAuthor')
  const year = article.publishedAt ? new Date(article.publishedAt).getFullYear() : ''
  const journal = article.journalName || ''
  const doi = article.doi ? `. https://doi.org/${article.doi}` : ''
  return `${authorStr}. (${year}). ${article.title}. ${journal}${doi}`
}

export default function ArticleActions({ article }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [showCitation, setShowCitation] = useState(false)
  const [copied, setCopied] = useState(false)
  const citation = formatCitation(article, t)

  const canDownloadPdf = canDo(user, 'canDownload')
  const doiUrl = article?.doi ? `https://doi.org/${article.doi}` : null
  const sourceUrl = article?.sources?.length ? article.sources[0].url : null
  const downloadUrl = sourceUrl || article?.pdfUrl || doiUrl

  const handleCopy = () => {
    navigator.clipboard.writeText(citation)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadBib = () => {
    const blob = new Blob([citation], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'references.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="py-3 border-t border-border">
      {/* Download / Read buttons */}
      <div className="flex flex-wrap gap-2.5 mb-3">
        {downloadUrl && canDownloadPdf ? (
          <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
            <Button size="sm">
              <Download size={14} /> {t('article.downloadArticle')}
            </Button>
          </a>
        ) : downloadUrl && !canDownloadPdf ? (
          <Link to="/checkout/standard">
            <Button size="sm">
              <Download size={14} /> {t('article.downloadNeedSub')}
            </Button>
          </Link>
        ) : null}
        {doiUrl && (
          <a href={doiUrl} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm">
              <ExternalLink size={14} /> {t('article.openDoi')}
            </Button>
          </a>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Button size="sm" onClick={() => setShowCitation(!showCitation)}>
          {t('article.howToCite')} <ArrowRight size={14} />
        </Button>
      </div>

      <AnimatePresence>
        {showCitation && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden"
          >
            <div className="bg-muted rounded-xl p-3.5 border border-border">
              <p className="text-xs text-muted-foreground leading-relaxed">{citation}</p>
              <button
                onClick={handleCopy}
                className="mt-2 flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? t('article.copied') : t('article.copy')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-3">
        <button
          onClick={handleDownloadBib}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors cursor-pointer px-3 py-1.5 rounded-lg border border-border hover:border-primary/30"
        >
          <BookOpen size={14} /> {t('article.bibliography')} <Download size={12} className="text-primary" />
        </button>
      </div>
    </div>
  )
}
