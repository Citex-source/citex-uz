import { Router } from 'express'
import crypto from 'crypto'
import { sequelize } from '../config/db.js'
import PaymentTransaction from '../models/PaymentTransaction.js'
import { auth } from '../middleware/auth.js'
import { activateSubscription } from '../utils/subscriptionActivation.js'

const router = Router()

const MERCHANT = process.env.PLATEGA_MERCHANT_ID || ''
const SECRET = process.env.PLATEGA_SECRET || ''
const API_URL = process.env.PLATEGA_URL || 'https://app.platega.io/transaction/process'
const PAYMENT_METHOD = parseInt(process.env.PLATEGA_PAYMENT_METHOD || '10', 10) // дефолт: карты РФ
const METHOD_IDS = { card: 10, sbp: 2, crypto: 13, intl: 12 } // ID методов Platega
const SITE_URL = process.env.SITE_URL || 'https://citex.uz'

// Цены в рублях — синхронно с фронтом (pricingPlans RUB)
const PRICES_RUB = { standard: 1490, pro: 3900, premium: 6900 }

// ─── Создание платежа Platega ────────────────────────────────────────────────
router.post('/order', auth, async (req, res) => {
  try {
    if (!MERCHANT || !SECRET) return res.status(503).json({ message: 'Platega в процессе подключения — скоро будет доступна' })
    const { plan, method, trial } = req.body || {}
    const isTrial = trial === true || trial === 'true'
    // Триал «3 дня за $1» — фиксируем план standard + пробную сумму (~$1 ≈ 99₽).
    // Активация на 3 дня делается через isTrial в activateSubscription (колбэк).
    const effPlan = isTrial ? 'standard' : plan
    if (!PRICES_RUB[effPlan]) return res.status(400).json({ message: 'Недопустимый тариф для рублёвой оплаты' })
    // триал только для юзеров без активной подписки
    if (isTrial && req.user.subscriptionStatus === 'active') {
      return res.status(400).json({ message: 'Пробный период доступен только новым пользователям' })
    }
    const paymentMethodId = METHOD_IDS[method] || PAYMENT_METHOD

    const amountRub = isTrial ? 99 : PRICES_RUB[effPlan]
    const txId = crypto.randomUUID()         // Platega требует UUID в поле id
    const orderId = `plt_${txId}`            // наш внутренний id (фронт-роутинг + payload)
    const origin = (req.get('Origin') || req.get('Referer') || SITE_URL).replace(/\/$/, '')

    await PaymentTransaction.create({
      provider: 'platega', orderId, providerTxId: txId, userId: req.user.id, plan: effPlan,
      amount: amountRub, currency: 'RUB', status: 'pending', isTrial,
    })

    const body = {
      paymentMethod: paymentMethodId,
      id: txId,
      paymentDetails: { amount: amountRub, currency: 'RUB' },
      description: isTrial ? 'CiteX — пробный период (3 дня)' : `CiteX — подписка ${effPlan}`,
      return: `${origin}/payment/success`,
      failedUrl: `${origin}/checkout/${effPlan}?order_id=${orderId}`,
      payload: orderId,
    }
    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: { 'X-MerchantId': MERCHANT, 'X-Secret': SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await resp.json().catch(() => ({}))
    const redirect = data?.redirect || data?.redirectUrl || data?.url
    if (!resp.ok || !redirect) {
      console.error('[Platega] create failed:', resp.status, JSON.stringify(data).slice(0, 300))
      return res.status(502).json({ message: 'Не удалось создать платёж Platega' })
    }
    console.log(`[Platega] order ${orderId} (${amountRub} RUB) tx=${txId}`)
    res.json({ orderId, checkoutUrl: redirect })
  } catch (err) {
    console.error('[Platega] order error:', err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Callback Platega (смена статуса транзакции) ─────────────────────────────
// POST с headers X-MerchantId + X-Secret, body {id, amount, currency, status, paymentMethod, payload}
router.post('/callback', async (req, res) => {
  try {
    if (req.get('X-MerchantId') !== MERCHANT || req.get('X-Secret') !== SECRET) {
      console.warn('[Platega] callback BAD AUTH')
      return res.status(401).json({ message: 'bad auth' })
    }
    const { id, status, payload } = req.body || {}
    const orderId = payload || (id ? `plt_${id}` : null)
    const tx = await PaymentTransaction.findOne({ where: { provider: 'platega', orderId } })
    if (!tx) return res.status(404).json({ message: 'order not found' })

    const st = String(status || '').toUpperCase()
    if (st === 'CONFIRMED') {
      if (tx.status === 'paid') return res.json({ ok: true }) // идемпотентность
      await sequelize.transaction(async (t) => {
        await tx.update({ status: 'paid' }, { transaction: t })
        await activateSubscription({
          userId: tx.userId, plan: tx.plan, isTrial: tx.isTrial,
          paymentMethod: 'platega', priceValue: Number(tx.amount),
        }, t)
      })
      console.log(`[Platega] CONFIRMED ${tx.orderId} → подписка ${tx.plan} активирована`)
    } else if (['CANCELED', 'CHARGEBACKED'].includes(st)) {
      if (tx.status === 'pending') await tx.update({ status: 'failed' })
    }
    res.json({ ok: true })
  } catch (err) {
    console.error('[Platega] callback error:', err)
    res.status(500).json({ message: 'error' })
  }
})

// ─── Поллинг статуса заказа ──────────────────────────────────────────────────
router.get('/order/:orderId', auth, async (req, res) => {
  try {
    const tx = await PaymentTransaction.findOne({
      where: { orderId: req.params.orderId, userId: req.user.id, provider: 'platega' },
    })
    if (!tx) return res.status(404).json({ message: 'Заказ не найден' })
    res.json({ orderId: tx.orderId, status: tx.status, plan: tx.plan, paid: tx.status === 'paid' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
