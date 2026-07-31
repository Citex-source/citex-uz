import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CreditCard, Check, ArrowLeft, Shield, Lock } from 'lucide-react'
import { pricingPlans } from '../data/pricingPlans'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import toast from 'react-hot-toast'
import { useI18n, pick } from '../i18n/index'
import useDocumentMeta from '../utils/useDocumentMeta'
import { translateBackendError } from '../utils/translateError'

// Способы оплаты — привязаны к валюте, показываются только те, что подходят под currency
const paymentMethods = [
  { id: 'payme', name: 'Payme', color: '#00CCCC', letter: 'P', cur: ['UZS'] },
  { id: 'click', name: 'Click', color: '#F4A100', letter: 'C', cur: ['UZS'] },
  { id: 'platega', name: 'СБП', color: '#2563EB', letter: 'С', cur: ['RUB'] },
  { id: 'crypto', name: 'Crypto', color: '#7C3AED', letter: '₿', cur: ['RUB', 'USD'] },
]

// Эндпоинт создания заказа + разрешённые домены чекаута по провайдеру
const PAY_PROVIDERS = {
  payme:     { url: '/subscriptions/payme/order', hosts: ['checkout.paycom.uz', 'payme.uz', 'test.paycom.uz'] },
  click:     { url: '/click/order',                hosts: ['my.click.uz'] },
  cryptomus: { url: '/cryptomus/create',           hosts: ['pay.cryptomus.com', 'cryptomus.com'] },
  platega:   { url: '/platega/order', method: 'sbp',    hosts: ['app.platega.io', 'platega.io', 'pay.platega.io'] },
  crypto:    { url: '/platega/order', method: 'crypto', hosts: ['app.platega.io', 'platega.io', 'pay.platega.io'] },
}

// Map tier slugs to valid plan slugs for backend
const validTiers = ['standard', 'pro', 'premium']

export default function CheckoutPage() {
  const { planId } = useParams()
  const navigate = useNavigate()
  const { setUser } = useAuth()
  const [selectedPayment, setSelectedPayment] = useState('')
  const [loading, setLoading] = useState(false)
  const { t, lang } = useI18n()
  useDocumentMeta({
    title: pick(lang, 'Оплата', 'To\'lov', 'Payment'),
    description: pick(lang, 'Оплата подписки на CiteX.', 'CiteX obunasi uchun to\'lov.', 'Payment for CiteX subscription.'),
  })
  const [searchParams] = useSearchParams()
  const pollingRef = useRef(null)

  // Find plan by tier slug
  const plan = pricingPlans.find((p) => p.tier === planId)

  // Валюта — тот же ключ localStorage, что и на /pricing; если пусто, спрашиваем /api/geo
  const [currency, setCurrency] = useState(() => {
    try { return localStorage.getItem('sc_cur_v2') || null } catch { return null }
  })
  useEffect(() => {
    if (currency) return
    fetch('/api/geo').then((r) => r.json()).then((d) => setCurrency(d?.currency || 'USD')).catch(() => setCurrency('USD'))
  }, [])
  const curr = currency || 'UZS'
  const price = plan?.prices?.[curr] ?? plan?.price ?? 0
  const currencySymbol = curr === 'RUB' ? '₽' : curr === 'USD' ? '$' : pick(lang, 'сум', 'so\'m', 'sum')
  const availableMethods = paymentMethods.filter((pm) => !pm.cur || pm.cur.includes(curr))

  useEffect(() => {
    // Redirect if invalid tier or free tier (no checkout needed)
    if (!validTiers.includes(planId)) {
      navigate('/pricing')
    }
  }, [planId])

  if (!plan) return null

  // Poll for payment completion (when returning from a provider's checkout form)
  useEffect(() => {
    const orderId = searchParams.get('order_id')
    if (!orderId) return

    setLoading(true)
    let attempts = 0
    // Определяем провайдера по префиксу order_id (clk_ Click, cr_ Cryptomus, plt_ Platega, иначе Payme)
    const pollUrl = orderId.startsWith('clk_') ? `/click/order/${orderId}`
      : orderId.startsWith('cr_') ? `/cryptomus/order/${orderId}`
      : orderId.startsWith('plt_') ? `/platega/order/${orderId}`
      : `/subscriptions/payme/order/${orderId}`
    pollingRef.current = setInterval(async () => {
      attempts++
      try {
        const res = await api.get(pollUrl)
        const failed = res.data.state < 0 || ['cancelled', 'failed'].includes(res.data.status)
        if (res.data.paid) {
          clearInterval(pollingRef.current)
          const meRes = await api.get('/auth/me')
          setUser(meRes.data)
          toast.success(t('checkout.success'))
          navigate('/payment/success')
        } else if (failed) {
          clearInterval(pollingRef.current)
          setLoading(false)
          toast.error(pick(lang, 'Оплата отменена', 'To\'lov bekor qilindi', 'Payment cancelled'))
          navigate('/payment/failure')
        } else if (attempts > 60) {
          clearInterval(pollingRef.current)
          setLoading(false)
        }
      } catch {
        if (attempts > 5) {
          clearInterval(pollingRef.current)
          setLoading(false)
        }
      }
    }, 3000)

    return () => clearInterval(pollingRef.current)
  }, [searchParams])

  const handleTrial = async () => {
    if (!selectedPayment) {
      toast(pick(lang, 'Сначала выберите способ оплаты', 'Avval to\'lov usulini tanlang', 'First select a payment method'), { icon: '💳' })
      return
    }
    setLoading(true)
    try {
      let checkoutUrl, hosts
      if (selectedPayment === 'payme') {
        checkoutUrl = (await api.post('/subscriptions/payme/trial')).data.checkoutUrl
        hosts = PAY_PROVIDERS.payme.hosts
      } else {
        const provider = PAY_PROVIDERS[selectedPayment]
        if (!provider || provider.stub) {
          toast(pick(lang, 'Способ оплаты в процессе подключения', 'To\'lov usuli tez orada', 'Payment method is being connected'), { icon: '⏳' })
          setLoading(false)
          return
        }
        checkoutUrl = (await api.post(provider.url, { plan: 'standard', method: provider.method, trial: true })).data.checkoutUrl
        hosts = provider.hosts
      }
      const urlObj = new URL(checkoutUrl)
      if (!hosts.includes(urlObj.hostname)) throw new Error('Invalid payment URL')
      window.location.href = checkoutUrl
    } catch (err) {
      toast.error(translateBackendError(err.response?.data?.message, t) || t('checkout.error'))
      setLoading(false)
    }
  }

  const handlePay = async () => {
    if (!selectedPayment) return
    setLoading(true)

    try {
      const provider = PAY_PROVIDERS[selectedPayment]
      if (provider?.stub) {
        toast(pick(lang, 'Способ оплаты в процессе подключения — скоро', 'To\'lov usuli ulanmoqda, tez orada', 'Payment method is being connected — soon'), { icon: '⏳' })
        setLoading(false)
        return
      }
      if (!provider) {
        toast.error(pick(lang, 'Метод оплаты не поддерживается', 'To\'lov usuli qo\'llab-quvvatlanmaydi', 'Payment method is not supported'))
        return
      }
      // Создаём заказ у выбранного провайдера (Payme / Click / Platega / Crypto)
      const res = await api.post(provider.url, { plan: planId, method: provider.method })
      const checkoutUrl = res.data.checkoutUrl
      try {
        const urlObj = new URL(checkoutUrl)
        if (!provider.hosts.includes(urlObj.hostname)) throw new Error('Invalid payment URL')
        window.location.href = checkoutUrl
      } catch {
        toast.error(pick(lang, 'Ошибка платёжной системы', 'To\'lov tizimi xatosi', 'Payment system error'))
        setLoading(false)
      }
      return
    } catch (err) {
      toast.error(translateBackendError(err.response?.data?.message, t) || t('checkout.error'))
      navigate('/payment/failure')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6 cursor-pointer">
          <ArrowLeft size={16} /> {t('checkout.back')}
        </button>

        <h1 className="text-2xl font-bold text-foreground mb-8">{t('checkout.title')}</h1>

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <div className="bg-card rounded-2xl border border-border shadow-sm p-6 sticky top-24">
              <h2 className="font-semibold text-foreground mb-4">{t('checkout.yourOrder')}</h2>
              <div className="bg-primary/5 rounded-xl p-4 mb-4">
                <h3 className="font-bold text-primary">{t(plan.nameKey)}</h3>
                <div className="mt-2">
                  <span className="text-2xl font-extrabold text-foreground">{price.toLocaleString('ru-RU')}</span>
                  <span className="text-sm text-muted-foreground ml-1">{currencySymbol}/{pick(lang, 'мес', 'oy', 'mo')}</span>
                </div>
              </div>
              <ul className="space-y-2">
                {plan.featureKeys.map((fk) => (
                  <li key={fk} className="flex items-start gap-2 text-sm">
                    <Check size={14} className="mt-0.5 text-primary shrink-0" />
                    <span className="text-muted-foreground">{t(fk)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
              <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                <CreditCard size={20} className="text-primary" />
                {t('checkout.paymentMethod')}
              </h2>
              <div className="grid sm:grid-cols-2 gap-3 mb-6">
                {availableMethods.map((pm) => (
                  <button
                    key={pm.id}
                    onClick={() => !pm.disabled && setSelectedPayment(pm.id)}
                    disabled={pm.disabled}
                    className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all ${
                      pm.disabled
                        ? 'border-border opacity-50 cursor-not-allowed'
                        : selectedPayment === pm.id
                          ? 'border-primary bg-primary/5 cursor-pointer'
                          : 'border-border hover:border-border cursor-pointer'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex items-center justify-center bg-white border border-border shrink-0">
                      <img src={`/pay/${pm.id}.svg?v=6`} alt={pm.name} className="w-full h-full object-contain" loading="lazy" />
                    </div>
                    <div className="flex flex-col items-start">
                      <span className="font-medium text-foreground">{pm.name}</span>
                      {pm.disabled && <span className="text-xs text-muted-foreground">{t('checkout.comingSoon') || 'Скоро'}</span>}
                    </div>
                    {selectedPayment === pm.id && <Check size={16} className="text-primary ml-auto" />}
                  </button>
                ))}
              </div>
              <button
                onClick={handlePay}
                disabled={!selectedPayment || loading}
                className="w-full py-3 bg-primary text-white rounded-xl font-medium hover:bg-primary-dark transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> {t('checkout.processing')}</>
                ) : (
                  <>{t('checkout.pay')} {price.toLocaleString('ru-RU')} {currencySymbol}</>
                )}
              </button>

              {planId === 'standard' && (
                <button
                  onClick={handleTrial}
                  disabled={loading}
                  className="w-full py-3 mt-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pick(lang, 'Попробовать 3 дня за $1', '3 kun uchun $1 ga sinab ko\'ring', 'Try 3 days for $1')}
                </button>
              )}

              {/* Trust badges */}
              <div className="flex flex-wrap items-center justify-center gap-4 mt-4 pt-4 border-t border-border">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Lock className="w-3.5 h-3.5 text-green-500" />
                  SSL
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Shield className="w-3.5 h-3.5 text-green-500" />
                  {pick(lang, 'Безопасная оплата', 'Xavfsiz to\'lov', 'Secure payment')}
                </span>
                <span className="text-xs text-muted-foreground">
                  256-bit {pick(lang, 'шифрование', 'shifrlash', 'encryption')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
