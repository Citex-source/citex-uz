import { Router } from 'express'
import crypto from 'crypto'
import { sequelize } from '../config/db.js'
import PaymentTransaction from '../models/PaymentTransaction.js'
import { auth } from '../middleware/auth.js'
import { activateSubscription } from '../utils/subscriptionActivation.js'

const router = Router()

const MERCHANT = process.env.CRYPTOMUS_MERCHANT || ''
const API_KEY = process.env.CRYPTOMUS_API_KEY || ''
const API_URL = 'https://api.cryptomus.com/v1/payment'
const SITE_URL = process.env.SITE_URL || 'https://citex.uz'

// Цены в USD для крипты (стандарт $15, про $40)
const PRICES_USD = { standard: 15, pro: 40 }

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex')
// Подпись Cryptomus = md5( base64( json ) + API_KEY ), json со слэш-эскейпом как в PHP json_encode
const sign = (payloadObj) => {
  const json = JSON.stringify(payloadObj).replace(/\//g, '\\/')
  return md5(Buffer.from(json).toString('base64') + API_KEY)
}

// ─── Создание крипто-инвойса ─────────────────────────────────────────────────
router.post('/create', auth, async (req, res) => {
  try {
    if (!MERCHANT || !API_KEY) return res.status(503).json({ message: 'Cryptomus не настроен' })
    const { plan } = req.body || {}
    if (!PRICES_USD[plan]) return res.status(400).json({ message: 'Недопустимый тариф для крипты' })

    const amountUsd = PRICES_USD[plan]
    const orderId = `cr_${crypto.randomBytes(16).toString('hex')}`
    const origin = (req.get('Origin') || req.get('Referer') || SITE_URL).replace(/\/$/, '')

    await PaymentTransaction.create({
      provider: 'cryptomus', orderId, userId: req.user.id, plan,
      amount: amountUsd, currency: 'USD', status: 'pending',
    })

    const body = {
      amount: String(amountUsd.toFixed(2)),
      currency: 'USD',
      order_id: orderId,
      url_callback: `${SITE_URL}/api/cryptomus/webhook`,
      url_return: `${origin}/checkout/${plan}?order_id=${orderId}`,
      url_success: `${origin}/payment/success`,
      lifetime: 3600,
    }
    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: { merchant: MERCHANT, sign: sign(body), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await resp.json()
    if (!data?.result?.url) {
      console.error('[Cryptomus] create failed:', JSON.stringify(data).slice(0, 300))
      return res.status(502).json({ message: 'Не удалось создать крипто-платёж' })
    }
    await PaymentTransaction.update({ providerTxId: data.result.uuid }, { where: { orderId } })
    console.log(`[Cryptomus] invoice ${orderId} (${amountUsd} USD) uuid=${data.result.uuid}`)
    res.json({ orderId, checkoutUrl: data.result.url })
  } catch (err) {
    console.error('[Cryptomus] create error:', err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Вебхук Cryptomus (статус оплаты) ────────────────────────────────────────
router.post('/webhook', async (req, res) => {
  try {
    const data = { ...req.body }
    const recvSign = data.sign
    delete data.sign
    if (!recvSign || sign(data) !== recvSign) {
      console.warn('[Cryptomus] webhook BAD SIGN')
      return res.status(400).json({ message: 'bad sign' })
    }

    const orderId = data.order_id
    const tx = await PaymentTransaction.findOne({ where: { orderId, provider: 'cryptomus' } })
    if (!tx) return res.status(404).json({ message: 'order not found' })

    const status = String(data.status || '')
    // Успешные статусы Cryptomus
    if (status === 'paid' || status === 'paid_over') {
      if (tx.status === 'paid') return res.json({ ok: true })  // идемпотентность
      await sequelize.transaction(async (t) => {
        await tx.update({ status: 'paid', providerTxId: data.uuid || tx.providerTxId }, { transaction: t })
        await activateSubscription({
          userId: tx.userId, plan: tx.plan, isTrial: tx.isTrial,
          paymentMethod: 'cryptomus', priceValue: Number(tx.amount),
        }, t)
      })
      console.log(`[Cryptomus] PAID ${orderId} → подписка ${tx.plan} активирована`)
    } else if (['cancel', 'fail', 'wrong_amount', 'system_fail'].includes(status)) {
      if (tx.status === 'pending') await tx.update({ status: 'failed' })
    }
    res.json({ ok: true })
  } catch (err) {
    console.error('[Cryptomus] webhook error:', err)
    res.status(500).json({ message: 'error' })
  }
})

// ─── Поллинг статуса заказа ───────────────────────────────────────────────────
router.get('/order/:orderId', auth, async (req, res) => {
  try {
    const tx = await PaymentTransaction.findOne({
      where: { orderId: req.params.orderId, userId: req.user.id, provider: 'cryptomus' },
    })
    if (!tx) return res.status(404).json({ message: 'Заказ не найден' })
    res.json({ orderId: tx.orderId, status: tx.status, plan: tx.plan, paid: tx.status === 'paid' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
