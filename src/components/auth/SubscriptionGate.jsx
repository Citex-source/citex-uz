import { Link } from 'react-router-dom'
import { Lock, Sparkles } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { canDo } from '../../utils/permissions'
import { useI18n, pick } from '../../i18n/index'

/**
 * Wraps content that requires a certain subscription level.
 * permission -- key from PLANS (canReadFullText, canDownload, etc.)
 * requiredPlan -- plan slug for CTA button (standard/pro)
 */
export default function SubscriptionGate({ children, permission, requiredPlan = 'standard', message }) {
  const { user } = useAuth()
  const { lang } = useI18n()

  if (canDo(user, permission)) return children

  const planNames = {
    free: pick(lang, 'Бесплатный', 'Bepul', 'Free'),
    basic: pick(lang, 'Базовый', 'Oddiy', 'Basic'),
    standard: pick(lang, 'Стандарт', 'Standart', 'Standard'),
    premium: pick(lang, 'Премиум', 'Premium', 'Premium'),
    pro: pick(lang, 'Про', 'Pro', 'Pro'),
  }
  const planSlug = requiredPlan

  return (
    <div className="relative">
      {/* Blurred preview */}
      <div className="select-none pointer-events-none" style={{ filter: 'blur(4px)', opacity: 0.4, maxHeight: 160, overflow: 'hidden' }}>
        {children}
      </div>

      {/* Overlay */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="bg-card/95 backdrop-blur-sm rounded-2xl border border-border shadow-lg p-6 text-center max-w-sm mx-auto">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-3">
            <Lock size={22} className="text-primary" />
          </div>
          <h3 className="font-bold text-foreground mb-1">{pick(lang, 'Требуется подписка', 'Obuna talab qilinadi', 'Subscription required')}</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {message || pick(lang, 'Для доступа к полному тексту статьи оформите подписку', 'Maqolaning to\'liq matniga kirish uchun obuna rasmiylshtiring', 'Subscribe to access the full text of the article')}
          </p>
          <div className="flex gap-2 justify-center">
            {!user && (
              <Link
                to="/login"
                className="px-4 py-2 text-sm text-primary border border-primary rounded-lg hover:bg-primary/5 transition-colors"
              >
                {pick(lang, 'Войти', 'Kirish', 'Log in')}
              </Link>
            )}
            <Link
              to={`/checkout/${planSlug}`}
              className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1.5"
            >
              <Sparkles size={14} /> {pick(lang, `Подписка «${planNames[planSlug]}»`, `Obuna «${planNames[planSlug]}»`, `Subscription «${planNames[planSlug]}»`)}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
