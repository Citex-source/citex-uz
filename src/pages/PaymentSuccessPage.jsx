import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle, Home, User } from 'lucide-react'
import { useI18n } from '../i18n/index'

export default function PaymentSuccessPage() {
  const { t } = useI18n()

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, type: 'spring' }}
        className="text-center max-w-md"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
        >
          <CheckCircle size={80} className="text-primary mx-auto mb-6" />
        </motion.div>

        <h1 className="text-2xl font-bold text-foreground mb-2">{t('payment.success')}</h1>
        <p className="text-muted-foreground mb-8">
          {t('payment.successDesc')}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="px-6 py-2.5 bg-primary text-white rounded-xl font-medium text-sm hover:bg-primary-dark transition-colors flex items-center justify-center gap-2"
          >
            <Home size={16} /> {t('payment.toHome')}
          </Link>
          <Link
            to="/profile"
            className="px-6 py-2.5 bg-muted text-foreground rounded-xl font-medium text-sm hover:bg-secondary transition-colors flex items-center justify-center gap-2"
          >
            <User size={16} /> {t('payment.toProfile')}
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
