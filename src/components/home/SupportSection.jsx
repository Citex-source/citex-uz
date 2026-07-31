import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n'

const paymentMethods = [
  { name: 'OSON', bg: '#E8F5E9', color: '#2E7D32', logo: 'O' },
  { name: 'Payme', bg: '#E3F2FD', color: '#1565C0', logo: 'P' },
  { name: 'Click', bg: '#FFF3E0', color: '#E65100', logo: 'C' },
]

export default function SupportSection() {
  const navigate = useNavigate()
  const { t } = useI18n()
  return (
    <section className="py-14 bg-primary relative overflow-hidden">
      {/* Subtle glow */}
      <div className="absolute -top-20 -right-20 w-[400px] h-[400px] bg-white/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute -bottom-20 -left-20 w-[300px] h-[300px] bg-white/5 rounded-full blur-[80px] pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-2xl md:text-3xl font-bold text-primary-foreground"
        >
          {t('sections.support')}
        </motion.h2>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mt-8 flex flex-wrap justify-center gap-4"
        >
          {paymentMethods.map((m) => (
            <motion.button
              key={m.name}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/checkout/standard')}
              className="flex items-center gap-3 px-6 py-3 bg-white/10 backdrop-blur-sm rounded-xl border border-white/15 hover:bg-white/20 transition-colors cursor-pointer"
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-base"
                style={{ backgroundColor: m.bg, color: m.color }}
              >
                {m.logo}
              </div>
              <span className="font-semibold text-primary-foreground">{m.name}</span>
            </motion.button>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
