import { motion } from 'framer-motion'

export default function BannerSection() {
  return (
    <section className="py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5 }}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary via-[#0f766e] to-[#134e4a] text-primary-foreground"
        >
          {/* Bg decorations */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-white/5 rounded-full -translate-y-1/3 translate-x-1/4" />
          <div className="absolute bottom-0 left-0 w-56 h-56 bg-white/5 rounded-full translate-y-1/3 -translate-x-1/4" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[200px] bg-white/3 rounded-full blur-3xl" />

          <div className="relative z-10 py-14 md:py-20 px-8 text-center">
            <motion.h2
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight"
            >
              CiteX
            </motion.h2>

            {/* Dots */}
            <div className="mt-8 flex justify-center gap-2">
              <div className="w-7 h-[6px] rounded-full bg-card" />
              <div className="w-[6px] h-[6px] rounded-full bg-white/40" />
              <div className="w-[6px] h-[6px] rounded-full bg-white/40" />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
