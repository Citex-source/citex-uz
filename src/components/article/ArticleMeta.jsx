import { Calendar, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n'

export default function ArticleMeta({ article }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const date = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('ru-RU')
    : '\u2014'
  const keywords = article.keywords || []

  return (
    <div className="py-3 border-t border-border">
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Calendar size={13} className="text-muted-foreground" /> {date}
        </span>
        {article.journalName && (
          <span>{t('article.journal')} {article.journalId ? (
            <strong className="text-primary hover:underline cursor-pointer" onClick={() => navigate(`/journal/${article.journalId}`)}>{article.journalName}</strong>
          ) : (
            <strong className="text-foreground">{article.journalName}</strong>
          )}</span>
        )}
        {article.volume && (
          <span className="text-muted-foreground">{article.volume}</span>
        )}
        {article.doi && (
          <a
            href={`https://doi.org/${article.doi}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
          >
            DOI <ExternalLink size={10} />
          </a>
        )}
      </div>
      {keywords.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {keywords.map((kw) => (
            <span
              key={kw}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-full bg-secondary text-muted-foreground"
            >
              {kw}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
