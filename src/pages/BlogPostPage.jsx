import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronLeft, Calendar, User, Send, ArrowRight } from 'lucide-react'
import DOMPurify from 'dompurify'
import toast from 'react-hot-toast'
import { useI18n, pick } from '../i18n/index'
import { blogApi, subscribersApi } from '../lib/api'
import { Breadcrumbs } from '../components/ui/Breadcrumbs'

export default function BlogPostPage() {
  const { slug } = useParams()
  const { t, lang } = useI18n()
  const [post, setPost] = useState(null)
  const [relatedPosts, setRelatedPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [subscribeName, setSubscribeName] = useState('')
  const [subscribeEmail, setSubscribeEmail] = useState('')
  const [subLoading, setSubLoading] = useState(false)

  const handleSubscribe = async () => {
    if (!subscribeEmail.trim() || !subscribeEmail.includes('@')) {
      toast.error(pick(lang, 'Введите корректный email', 'To\'g\'ri email kiriting', 'Enter a valid email'))
      return
    }
    setSubLoading(true)
    try {
      const res = await subscribersApi.subscribe(subscribeEmail)
      toast.success(res.data.message || pick(lang, 'Подписка оформлена!', 'Obuna rasmiylashtirildi!', 'Subscription complete!'))
      setSubscribeName('')
      setSubscribeEmail('')
    } catch {
      toast.error(pick(lang, 'Ошибка подписки', 'Obuna xatosi', 'Subscription error'))
    } finally {
      setSubLoading(false)
    }
  }

  useEffect(() => {
    blogApi.get(slug)
      .then((res) => setPost(res.data))
      .catch((err) => console.error('BlogPostPage load error:', err))
      .finally(() => setLoading(false))

    blogApi.list({ limit: 4 })
      .then((res) => {
        const d = res.data
        const list = Array.isArray(d) ? d : d.posts ?? d.data ?? []
        setRelatedPosts(list.filter(p => p.slug !== slug).slice(0, 3))
      })
      .catch(() => {})
  }, [slug])

  const getField = (field) => {
    if (!post) return ''
    if (lang === 'uz' && post[field + 'Uz']) return post[field + 'Uz']
    return post[field]
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!post) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-[800px] mx-auto px-4 py-20 text-center">
          <p className="text-2xl font-bold text-muted-foreground mb-4">404</p>
          <p className="text-muted-foreground">{t('blog.empty')}</p>
          <Link to="/blog" className="mt-4 inline-flex items-center gap-1 text-primary text-sm font-medium">
            <ChevronLeft size={14} /> {t('blog.back')}
          </Link>
        </div>
      </div>
    )
  }

  const formattedDate = new Date(post.createdAt).toLocaleDateString(
    pick(lang, 'ru-RU', 'uz-UZ', 'en-US'),
    { day: '2-digit', month: '2-digit', year: 'numeric' }
  )

  const tags = post.tags || []

  return (
    <div className="min-h-screen bg-background">
      {/* Article metadata */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <User size={16} className="text-primary" />
              <span>{post.author || 'CiteX'}</span>
            </span>
            <span className="flex items-center gap-2">
              <Calendar size={16} className="text-primary" />
              <span>{formattedDate}</span>
            </span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <span className="text-sm text-muted-foreground font-medium">
                {pick(lang, 'Ключевое слово:', 'Kalit so\'z:', 'Keyword:')}
              </span>
              {tags.map((tag, i) => (
                <span
                  key={i}
                  className="px-4 py-1 text-sm border border-border rounded-full text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Breadcrumb bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        <Breadcrumbs items={[
          { label: pick(lang, 'Блог', 'Blog', 'Blog'), to: '/blog' },
          { label: getField('title')?.slice(0, 50) }
        ]} />
      </div>

      {/* Two-column layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* LEFT — main content */}
          <motion.article
            className="flex-1 min-w-0"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {post.coverImage && (
              <img
                src={post.coverImage}
                alt={getField('title')}
                className="w-full h-72 object-cover rounded-2xl mb-6"
              />
            )}

            <h1 className="text-2xl sm:text-3xl font-bold text-foreground leading-snug mb-6">
              {getField('title')}
            </h1>

            <div
              className="prose prose-sm max-w-none text-muted-foreground leading-relaxed"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(getField('content')) }}
            />
          </motion.article>

          {/* RIGHT — sidebar */}
          <aside className="w-full lg:w-[340px] shrink-0 space-y-6">
            {/* Related posts */}
            {relatedPosts.length > 0 && (
              <div className="bg-card rounded-2xl border border-border p-5">
                <h3 className="text-sm font-bold text-foreground mb-4">
                  {pick(lang, 'Другие статьи', 'Boshqa maqolalar', 'Other articles')}
                </h3>
                <div className="space-y-3">
                  {relatedPosts.map(rp => (
                    <Link
                      key={rp.id || rp.slug}
                      to={`/blog/${rp.slug}`}
                      className="group flex items-start gap-3"
                    >
                      {rp.coverImage ? (
                        <img src={rp.coverImage} alt={rp.title || 'Blog post'} className="w-16 h-12 rounded-lg object-cover shrink-0" />
                      ) : (
                        <div className="w-16 h-12 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <ArrowRight className="w-4 h-4 text-primary" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                          {lang === 'uz' && rp.titleUz ? rp.titleUz : rp.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(rp.createdAt).toLocaleDateString(pick(lang, 'ru-RU', 'uz-UZ', 'en-US'), { day: '2-digit', month: 'short' })}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Subscribe card */}
            <div className="bg-primary rounded-2xl p-5 text-white">
              <h3 className="text-base font-bold mb-1">
                {pick(lang, 'Подписаться на рассылку', 'Yangiliklar uchun obuna', 'Subscribe to newsletter')}
              </h3>
              <p className="text-sm text-white/70 mb-4">
                {pick(lang, 'Получайте последние новости на почту', 'Eng so\'nggi yangiliklarni oling', 'Get the latest news to your inbox')}
              </p>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder={pick(lang, 'Ваше имя', 'Ismingiz', 'Your name')}
                  value={subscribeName}
                  onChange={(e) => setSubscribeName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg text-sm text-foreground bg-white outline-none placeholder:text-muted-foreground"
                />
                <input
                  type="email"
                  placeholder={pick(lang, 'Ваша почта', 'Pochtangiz', 'Your email')}
                  value={subscribeEmail}
                  onChange={(e) => setSubscribeEmail(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg text-sm text-foreground bg-white outline-none placeholder:text-muted-foreground"
                />
                <button
                  onClick={handleSubscribe}
                  disabled={subLoading}
                  className="w-full bg-white text-primary font-semibold py-2.5 rounded-lg text-sm hover:bg-white/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Send size={16} />
                  {subLoading
                    ? pick(lang, 'Отправка...', 'Yuborilmoqda...', 'Sending...')
                    : pick(lang, 'Отправить', 'Yuborish', 'Send')}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
