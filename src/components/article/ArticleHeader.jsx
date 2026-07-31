import { useState } from 'react'
import { motion } from 'framer-motion'
import { Share2, Bookmark, BookmarkCheck, Download, Volume2, Eye, BookOpen } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { useI18n } from '../../i18n'

export default function ArticleHeader({ article }) {
  const { t } = useI18n()
  const [bookmarked, setBookmarked] = useState(false)

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({ title: article.title, url: window.location.href }).catch((err) => console.error('ArticleHeader share error:', err))
    } else {
      navigator.clipboard.writeText(window.location.href)
      toast.success(t('article.linkCopied'))
    }
  }

  const handleBookmark = () => {
    setBookmarked((b) => !b)
    toast.success(bookmarked ? t('article.bookmarkRemoved') : t('article.bookmarkAdded'))
  }

  const handleDownload = () => {
    const url = article?.pdfUrl || article?.sources?.[0]?.url
    if (url) {
      window.open(url, '_blank')
    } else {
      toast(t('article.pdfSoon'))
    }
  }

  const handleListen = () => {
    toast(t('article.listenSoon'))
  }

  const actionButtons = [
    { Icon: Share2, handler: handleShare, title: t('article.share') },
    { Icon: bookmarked ? BookmarkCheck : Bookmark, handler: handleBookmark, title: t('article.bookmark'), active: bookmarked },
    { Icon: Download, handler: handleDownload, title: t('article.downloadPdf') },
    { Icon: Volume2, handler: handleListen, title: t('article.listen') },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col sm:flex-row gap-5 pb-5 border-b border-border"
    >
      {/* Cover */}
      <div className="shrink-0">
        {article.coverImage ? (
          <img
            src={article.coverImage}
            alt={article.title}
            className="w-[130px] h-[170px] rounded-xl object-cover shadow-md"
          />
        ) : (
          <div className="w-[130px] h-[170px] bg-gradient-to-br from-[#1a3a4a] to-[#0d2836] rounded-xl flex flex-col items-center justify-center shadow-md relative overflow-hidden">
            <div className="absolute inset-0 bg-primary/10" />
            <BookOpen size={36} className="text-primary/50 relative z-10" />
            <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-black/30 to-transparent" />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {article.issn && (
            <span className="px-2.5 py-1 bg-primary/10 text-primary rounded-full font-semibold">
              ISSN: {article.issn}
            </span>
          )}
          <span className="flex items-center gap-1 text-muted-foreground">
            <Eye size={13} /> {(article.views || 0).toLocaleString()}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <Download size={13} /> {(article.downloads || 0).toLocaleString()}
          </span>
          {(article.metrics?.citations || 0) > 0 && (
            <span className="text-primary font-semibold">
              {t('article.citationsLabel')} {article.metrics?.citations}
            </span>
          )}
        </div>

        <h1 className="mt-3 text-base md:text-lg font-bold text-foreground leading-snug">
          {article.title}
        </h1>

        {/* Action icons */}
        <div className="mt-3 flex items-center gap-2">
          {actionButtons.map(({ Icon, handler, title, active }, i) => (
            <motion.button
              key={i}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={handler}
              title={title}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted border-border text-muted-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary'
              }`}
            >
              <Icon size={14} />
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  )
}
