import { motion } from 'framer-motion'
import { useI18n } from '../../i18n'
import SubscriptionGate from '../auth/SubscriptionGate'

export default function MetricsRow({ article }) {
  const { t } = useI18n()
  const metricDefs = [
    { key: 'citations', label: t('article.citations'), color: 'text-muted-foreground', bg: 'bg-muted' },
    { key: 'crossref', label: 'Crossref', color: 'text-red-500', bg: 'bg-red-500/10' },
    { key: 'scopus', label: 'Scopus', color: 'text-orange-500', bg: 'bg-orange-500/10' },
    { key: 'googleScholar', label: 'Google Scholar', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  ]
  const metrics = article?.metrics || {}
  const visible = metricDefs.filter((m) => (metrics[m.key] || 0) > 0)
  if (visible.length === 0) return null

  return (
    <SubscriptionGate permission="canViewStats" requiredPlan="standard" message={t('article.statsRequiresSub')}>
      <div className="py-3 border-t border-border">
      <div className="flex flex-wrap gap-3">
        {visible.map((m) => (
          <motion.div
            key={m.key}
            whileHover={{ y: -2 }}
            className={`flex items-center gap-2 px-3 py-2 ${m.bg} rounded-xl border border-border`}
          >
            <span className={`text-lg font-bold ${m.color}`}>
              {metrics[m.key]}
            </span>
            <span className="text-xs text-muted-foreground">{m.label}</span>
          </motion.div>
        ))}
      </div>
      </div>
    </SubscriptionGate>
  )
}
