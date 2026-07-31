import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, ExternalLink, Globe, Loader } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { getSimilarPapers } from '../../api/external'
import { api } from '../../lib/api'
import { useI18n } from '../../i18n'

function SimilarPapers({ doi }) {
  const { t } = useI18n()
  const [papers, setPapers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!doi) { setLoading(false); return }
    getSimilarPapers(doi)
      .then((data) => setPapers(data || []))
      .catch((err) => { console.error('Sidebar similar papers load error:', err); setPapers([]) })
      .finally(() => setLoading(false))
  }, [doi])

  if (!doi) return null

  return (
    <motion.div
      initial={{ opacity: 0, x: 15 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="bg-muted rounded-2xl border border-border p-4"
    >
      <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
        <Globe size={14} className="text-primary" /> {t('sidebar.similar')}
        <span className="text-[10px] text-muted-foreground font-normal ml-auto">Semantic Scholar</span>
      </h3>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader size={18} className="animate-spin text-muted-foreground" />
        </div>
      ) : papers.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-3">{t('sidebar.noData')}</p>
      ) : (
        <div className="space-y-3">
          {papers.map((p, i) => (
            <div key={p.paperId || i} className="pb-3 border-b border-border last:border-0 last:pb-0">
              <p className="text-xs font-medium text-foreground line-clamp-2 leading-tight">{p.title}</p>
              {p.authors?.length > 0 && (
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {p.authors.slice(0, 2).join(', ')}{p.authors.length > 2 ? ' et al.' : ''}
                </p>
              )}
              <div className="flex items-center justify-between mt-1">
                <span className="text-[10px] text-muted-foreground">
                  {p.year || ''}
                  {p.citationCount > 0 ? ` \u00B7 ${p.citationCount} ${t('sidebar.cit')}` : ''}
                </span>
                <div className="flex gap-2">
                  {p.pdfUrl && (
                    <a href={p.pdfUrl} target="_blank" rel="noopener noreferrer"
                      className="text-[10px] text-green-600 hover:underline flex items-center gap-0.5">
                      <ExternalLink size={9} /> PDF
                    </a>
                  )}
                  {p.doi && (
                    <a href={`https://doi.org/${p.doi}`} target="_blank" rel="noopener noreferrer"
                      className="text-[10px] text-primary hover:underline flex items-center gap-0.5">
                      <ExternalLink size={9} /> DOI
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  )
}

export default function Sidebar() {
  const { t } = useI18n()
  const { id } = useParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [articleDoi, setArticleDoi] = useState(null)

  const handleNewsletter = () => {
    if (!email.trim() || !email.includes('@')) return toast.error(t('sidebar.invalidEmail'))
    toast.success(t('sidebar.subscribed'))
    setName('')
    setEmail('')
  }

  useEffect(() => {
    if (!id) return
    api.get(`/articles/${id}`, { params: { noView: 'true' } })
      .then((res) => { if (res.data?.doi) setArticleDoi(res.data.doi) })
      .catch((err) => console.error('Sidebar article DOI load error:', err))
  }, [id])

  return (
    <div className="space-y-5">
      {/* Similar papers */}
      {articleDoi && <SimilarPapers doi={articleDoi} />}

      {/* Newsletter */}
      <motion.div
        initial={{ opacity: 0, x: 15 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4, delay: articleDoi ? 0.45 : 0.15 }}
        className="bg-primary rounded-2xl p-4 text-primary-foreground"
      >
        <h3 className="text-sm font-bold mb-3">{t('sidebar.newsletter')}</h3>
        <div className="space-y-2.5">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('sidebar.yourName')}
            className="w-full px-3 py-2 text-xs bg-white/10 border border-white/20 rounded-xl placeholder-white/50 text-white focus:outline-none focus:border-white/40" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder={t('sidebar.yourEmail')}
            className="w-full px-3 py-2 text-xs bg-white/10 border border-white/20 rounded-xl placeholder-white/50 text-white focus:outline-none focus:border-white/40" />
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            onClick={handleNewsletter}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-card text-primary font-medium text-sm rounded-full hover:bg-card/90 transition-colors cursor-pointer">
            {t('sidebar.send')}
            <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center">
              <ArrowRight size={12} className="text-primary" />
            </div>
          </motion.button>
        </div>
      </motion.div>
    </div>
  )
}
