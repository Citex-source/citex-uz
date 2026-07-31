import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { XCircle, ArrowLeft, RotateCcw } from 'lucide-react'
import { useI18n } from '../i18n/index'

export default function PaymentFailurePage() {
  const { t } = useI18n()

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-center max-w-md"
      >
        <XCircle size={80} className="text-red-500 mx-auto mb-6" />
        <h1 className="text-2xl font-bold text-foreground mb-2">{t('payment.failure')}</h1>
        <p className="text-muted-foreground mb-8">
          {t('payment.failureDesc')}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="px-6 py-2.5 bg-muted text-foreground rounded-xl font-medium text-sm hover:bg-secondary transition-colors flex items-center justify-center gap-2"
          >
            <ArrowLeft size={16} /> {t('payment.toHome')}
          </Link>
          <button
            onClick={() => window.history.back()}
            className="px-6 py-2.5 bg-primary text-white rounded-xl font-medium text-sm hover:bg-primary-dark transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw size={16} /> {t('payment.tryAgain')}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
