import { useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Sparkles } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useI18n, pick } from '../../i18n/index'

export function WelcomeBanner() {
  const { user } = useAuth()
  const { lang } = useI18n()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('onboarding_dismissed') === 'true')

  if (!user || dismissed || user.subscriptionPlan !== 'none') return null

  const dismiss = () => { setDismissed(true); localStorage.setItem('onboarding_dismissed', 'true') }

  return (
    <div className="bg-gradient-to-r from-primary/10 to-primary/5 border-b border-primary/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Sparkles className="w-5 h-5 text-primary shrink-0" />
            <div>
              <p className="text-sm font-medium text-foreground">
                {pick(lang, `Добро пожаловать, ${user.name}!`, `Xush kelibsiz, ${user.name}!`, `Welcome, ${user.name}!`)}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {pick(lang, 'Попробуйте Standard 7 дней за 100 сум', 'Standard tarifni 7 kun 100 so\'mga sinab ko\'ring', 'Try Standard for 7 days for 100 sum')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link to="/pricing" className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
              {pick(lang, 'Попробовать', 'Sinab ko\'rish', 'Try it')}
            </Link>
            <button onClick={dismiss} className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
