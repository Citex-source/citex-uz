import { Router } from 'express'
import express from 'express'
import crypto from 'crypto'
import { sequelize } from '../config/db.js'
import PaymentTransaction from '../models/PaymentTransaction.js'
import { auth } from '../middleware/auth.js'
import { activateSubscription } from '../utils/subscriptionActivation.js'

const router = Router()

const SERVICE_ID = process.env.CLICK_SERVICE_ID || ''
const MERCHANT_ID = process.env.CLICK_MERCHANT_ID || ''
const SECRET_KEY = process.env.CLICK_SECRET_KEY || ''
const SITE_URL = process.env.SITE_URL || 'https://citex.uz'

// Цены в сумах (синхронно с pricingPlans.js UZS)
const PLAN_PRICES = { standard: 199000, pro: 288000, premium: 412000 }

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex')

// Click error codes
const E = { OK: 0, SIGN: -1, AMOUNT: -2, ACTION: -3, ALREADY: -4, NOTFOUND: -5, TXN: -6, CANCELLED: -9 }

// ─── Инициация: создаём заказ + ссылку на оплату my.click.uz ──────────────────
router.post('/order', auth, async (req, res) => {
  try {
    if (!SERVICE_ID || !MERCHANT_ID || !SECRET_KEY) return res.status(503).json({ message: 'Click не настроен' })
    const { plan, trial } = req.body || {}
    const isTrial = trial === true || trial === 'true'
    // Триал «3 дня за $1» → план standard + пробная сумма (~$1 ≈ 12500 сум), 3 дня через isTrial
    const effPlan = isTrial ? 'standard' : plan
    if (!PLAN_PRICES[effPlan]) return res.status(400).json({ message: 'Недопустимый тариф для Click' })
    if (isTrial && req.user.subscriptionStatus === 'active') {
      return res.status(400).json({ message: 'Пробный период доступен только новым пользователям' })
    }

    const amount = isTrial ? 12500 : PLAN_PRICES[effPlan]
    const orderId = `clk_${crypto.randomBytes(16).toString('hex')}`
    const origin = (req.get('Origin') || req.get('Referer') || SITE_URL).replace(/\/$/, '')

    await PaymentTransaction.create({
      provider: 'click', orderId, userId: req.user.id, plan: effPlan,
      amount, currency: 'UZS', status: 'pending', isTrial,
    })

    const returnUrl = `${origin}/checkout/${effPlan}?order_id=${orderId}`
    const checkoutUrl = `https://my.click.uz/services/pay?service_id=${SERVICE_ID}` +
      `&merchant_id=${MERCHANT_ID}&amount=${amount}&transaction_param=${orderId}` +
      `&return_url=${encodeURIComponent(returnUrl)}`

    console.log(`[Click] Order ${orderId}, plan=${plan}, amount=${amount} sum, userId=${req.user.id}`)
    res.json({ orderId, checkoutUrl })
  } catch (err) {
    console.error('[Click] order error:', err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Webhook: Prepare (action=0) + Complete (action=1). Click шлёт urlencoded ──
router.post('/webhook', express.urlencoded({ extended: true }), async (req, res) => {
  const p = req.body || {}
  const action = String(p.action)
  const base = {
    click_trans_id: p.click_trans_id,
    merchant_trans_id: p.merchant_trans_id,
  }

  // Проверка подписи
  const expected = action === '1'
    ? md5(`${p.click_trans_id}${p.service_id}${SECRET_KEY}${p.merchant_trans_id}${p.merchant_prepare_id}${p.amount}${p.action}${p.sign_time}`)
    : md5(`${p.click_trans_id}${p.service_id}${SECRET_KEY}${p.merchant_trans_id}${p.amount}${p.action}${p.sign_time}`)
  if (!p.sign_string || p.sign_string !== expected) {
    return res.json({ ...base, error: E.SIGN, error_note: 'SIGN CHECK FAILED' })
  }

  try {
    const tx = await PaymentTransaction.findOne({ where: { orderId: p.merchant_trans_id, provider: 'click' } })
    if (!tx) return res.json({ ...base, error: E.NOTFOUND, error_note: 'Order not found' })
    if (Math.abs(Number(p.amount) - Number(tx.amount)) > 0.01) {
      return res.json({ ...base, error: E.AMOUNT, error_note: 'Incorrect amount' })
    }
    if (tx.status === 'cancelled') return res.json({ ...base, error: E.CANCELLED, error_note: 'Cancelled' })

    // ── Prepare ──
    if (action === '0') {
      if (tx.status === 'paid') return res.json({ ...base, error: E.ALREADY, error_note: 'Already paid' })
      await tx.update({ providerTxId: String(p.click_trans_id), prepareId: String(tx.id), status: 'prepared' })
      return res.json({ ...base, merchant_prepare_id: tx.id, error: E.OK, error_note: 'Success' })
    }

    // ── Complete ──
    if (action === '1') {
      if (String(p.merchant_prepare_id) !== String(tx.prepareId)) {
        return res.json({ ...base, error: E.TXN, error_note: 'Prepare id mismatch' })
      }
      if (tx.status === 'paid') {
        return res.json({ ...base, merchant_confirm_id: tx.id, error: E.OK, error_note: 'Already success' })
      }
      // Click сообщил об ошибке оплаты
      if (Number(p.error) < 0) {
        await tx.update({ status: 'cancelled' })
        return res.json({ ...base, error: Number(p.error), error_note: p.error_note || 'Payment failed' })
      }
      await sequelize.transaction(async (t) => {
        await tx.update({ status: 'paid' }, { transaction: t })
        await activateSubscription({
          userId: tx.userId, plan: tx.plan, isTrial: tx.isTrial,
          paymentMethod: 'click', priceValue: Number(tx.amount),
        }, t)
      })
      console.log(`[Click] PAID ${tx.orderId} → подписка ${tx.plan} активирована`)
      return res.json({ ...base, merchant_confirm_id: tx.id, error: E.OK, error_note: 'Success' })
    }

    return res.json({ ...base, error: E.ACTION, error_note: 'Action not found' })
  } catch (err) {
    console.error('[Click] webhook error:', err)
    return res.json({ ...base, error: -7, error_note: 'Internal error' })
  }
})

// ─── Поллинг статуса ──────────────────────────────────────────────────────────
router.get('/order/:orderId', auth, async (req, res) => {
  try {
    const tx = await PaymentTransaction.findOne({
      where: { orderId: req.params.orderId, userId: req.user.id, provider: 'click' },
    })
    if (!tx) return res.status(404).json({ message: 'Заказ не найден' })
    res.json({ orderId: tx.orderId, status: tx.status, plan: tx.plan, paid: tx.status === 'paid' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
