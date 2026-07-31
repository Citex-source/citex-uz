import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n'
import SubscriptionGate from '../auth/SubscriptionGate'

export default function ArticleBody({ article }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const keywords = article?.keywords || []
  const sections = article?.content || []
  const abstract = article?.abstract

  return (
    <div className="py-4">
      {/* Keywords */}
      {keywords.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-5 text-xs">
          <span className="font-medium text-muted-foreground">{t('article.keywords')}</span>
          {keywords.map((kw, i) => (
            <span
              key={i}
              className="px-3 py-1 bg-secondary text-muted-foreground rounded-full"
            >
              {kw}
            </span>
          ))}
        </div>
      )}

      {/* Article text */}
      <div className="bg-muted rounded-2xl border border-border p-5 md:p-6">
        {article?.journalName && (
          <p className="text-xs text-muted-foreground mb-4">
            {article.journalId ? (
              <span className="text-primary hover:underline cursor-pointer" onClick={() => navigate(`/journal/${article.journalId}`)}>{article.journalName}</span>
            ) : article.journalName}{article.volume ? `, ${article.volume}` : ''}
          </p>
        )}

        {/* Abstract */}
        {abstract && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-4"
          >
            <h4 className="text-sm font-bold text-primary mb-1.5">{t('article.abstract')}</h4>
            <p className="text-sm text-muted-foreground leading-relaxed">{abstract}</p>
          </motion.div>
        )}

        {/* Content sections */}
        <SubscriptionGate permission="canReadFullText" requiredPlan="basic" message={t('article.fullTextRequiresSub')}>
          <>
            {sections.map((section, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="mb-4"
              >
                {section.heading && (
                  <h3 className="text-sm font-bold text-foreground mb-1.5">{section.heading}</h3>
                )}
                {section.text && (
                  <p className="text-sm text-muted-foreground leading-relaxed">{section.text}</p>
                )}
              </motion.div>
            ))}
            {sections.length === 0 && !abstract && (
              <p className="text-sm text-muted-foreground text-center py-4">
                {t('article.fullTextUnavailable')}
              </p>
            )}
          </>
        </SubscriptionGate>
      </div>
    </div>
  )
}
