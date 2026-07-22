import { Router } from 'express'
import crypto from 'crypto'
import { Op } from 'sequelize'
import { sequelize } from '../config/db.js'
import Subscription from '../models/Subscription.js'
import PaymeTransaction from '../models/PaymeTransaction.js'
import User from '../models/User.js'
import { auth, admin } from '../middleware/auth.js'

const router = Router()

// Единый источник цен (в сумах) — new tier structure 2026-04
// Legacy plans kept for backward compatibility
const PLAN_PRICES = {
  basic: 9900,        // legacy
  standard: 199000,   // 0.5 БРВ (БРВ=412000, UZ-цены привязаны к базовой величине, 2026-07)
  premium: 412000,    // 1 БРВ — синхронно с pricingPlans.js UZS
  free: 0,
  pro: 288000,        // 0.7 БРВ
}
const PLAN_PRICES_YEARLY = {
  standard: 1990000,  // ~10× месяца (2 мес бесплатно)
  pro: 2880000,
  premium: 4120000,
}
const PAYME_MERCHANT_ID = process.env.PAYME_MERCHANT_ID || ''
const PAYME_CHECKOUT_URL = process.env.PAYME_TEST_MODE === 'true'
  ? 'https://test.paycom.uz'
  : 'https://checkout.paycom.uz'
const SITE_URL = process.env.SITE_URL || 'https://inlibrary.sbs'

// Макс. количество pending заказов на пользователя
const MAX_PENDING_ORDERS = 3
// Время жизни pending заказа (state=0) — 1 час
const PENDING_ORDER_TTL = 3600000

// ─── Admin: список подписок ──────────────────────────────────────────────────
router.get('/', auth, admin, async (req, res) => {
  try {
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20))

    const { count: total, rows: subscriptions } = await Subscription.findAndCountAll({
      include: [{ model: User, attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })
    res.json({ subscriptions, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Создание подписки (только admin может активировать напрямую) ─────────────
// Обычные пользователи должны оплатить через Payme
router.post('/', auth, admin, async (req, res) => {
  try {
    const { plan, userId, email, months } = req.body
    if (!['basic', 'standard', 'premium', 'free', 'pro'].includes(plan)) {
      return res.status(400).json({ message: 'Недопустимый тариф' })
    }

    // Admin grant by email (not just userId) — the admin UI works with emails, not internal ids.
    let targetUserId = userId
    if (!targetUserId && email) {
      const byEmail = await User.findOne({ where: { email: String(email).trim().toLowerCase() } })
      if (!byEmail) return res.status(404).json({ message: `Пользователь с email ${email} не найден` })
      targetUserId = byEmail.id
    }
    targetUserId = targetUserId || req.user.id

    const targetUser = await User.findByPk(targetUserId)
    if (!targetUser) {
      return res.status(404).json({ message: 'Пользователь не найден' })
    }

    const price = PLAN_PRICES[plan]
    const mo = Math.max(1, Math.min(60, parseInt(months, 10) || 1))  // срок в месяцах (1..60), дефолт 1
    const endDate = new Date()
    endDate.setMonth(endDate.getMonth() + mo)

    const sub = await sequelize.transaction(async (t) => {
      // Деактивируем предыдущие активные подписки
      await Subscription.update(
        { status: 'cancelled' },
        { where: { userId: targetUserId, status: 'active' }, transaction: t }
      )

      const created = await Subscription.create({
        userId: targetUserId, plan, price, paymentMethod: 'admin',
        startDate: new Date(), endDate, status: 'active',
      }, { transaction: t })

      await User.update(
        { subscriptionPlan: plan, subscriptionStatus: 'active', subscriptionExpiresAt: endDate },
        { where: { id: targetUserId }, transaction: t }
      )

      return created
    })

    res.status(201).json(sub)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Admin: изменение статуса подписки ───────────────────────────────────────
router.put('/:id/status', auth, admin, async (req, res) => {
  try {
    const { status } = req.body
    if (!['active', 'cancelled', 'expired'].includes(status)) {
      return res.status(400).json({ message: 'Недопустимый статус' })
    }
    const sub = await Subscription.findByPk(req.params.id, {
      include: [{ model: User, attributes: ['id', 'name', 'email'] }],
    })
    if (!sub) return res.status(404).json({ message: 'Подписка не найдена' })

    await sequelize.transaction(async (t) => {
      await sub.update({ status }, { transaction: t })

      if (sub.userId) {
        if (status === 'active') {
          await User.update(
            { subscriptionPlan: sub.plan, subscriptionStatus: 'active', subscriptionExpiresAt: sub.endDate },
            { where: { id: sub.userId }, transaction: t }
          )
        } else {
          const otherActive = await Subscription.findOne({
            where: { userId: sub.userId, status: 'active', id: { [Op.ne]: sub.id } },
            transaction: t,
          })
          if (!otherActive) {
            await User.update(
              { subscriptionPlan: 'none', subscriptionStatus: status, subscriptionExpiresAt: null },
              { where: { id: sub.userId }, transaction: t }
            )
          }
        }
      }
    })

    res.json(sub)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Моя подписка ────────────────────────────────────────────────────────────
router.get('/my', auth, async (req, res) => {
  try {
    const sub = await Subscription.findOne({
      where: { userId: req.user.id, status: 'active' },
      order: [['createdAt', 'DESC']],
    })
    res.json(sub)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Отмена auto-renew у текущей активной подписки ───────────────────────────
router.patch('/me/cancel-renew', auth, async (req, res) => {
  try {
    const sub = await Subscription.findOne({
      where: { userId: req.user.id, status: 'active' },
      order: [['createdAt', 'DESC']],
    })
    if (!sub) return res.status(404).json({ message: 'Активная подписка не найдена' })

    sub.autoRenew = false
    sub.nextChargeAt = null
    await sub.save()
    console.log(`[Sub] auto-renew cancelled by userId=${req.user.id}, sub=${sub.id}`)
    res.json({ ok: true, message: 'Авто-продление отключено. Подписка работает до окончания периода.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Включить обратно auto-renew ─────────────────────────────────────────────
router.patch('/me/enable-renew', auth, async (req, res) => {
  try {
    const sub = await Subscription.findOne({
      where: { userId: req.user.id, status: 'active' },
      order: [['createdAt', 'DESC']],
    })
    if (!sub) return res.status(404).json({ message: 'Активная подписка не найдена' })
    sub.autoRenew = true
    if (sub.endDate && !sub.nextChargeAt) {
      sub.nextChargeAt = new Date(new Date(sub.endDate).getTime() - 24 * 3600 * 1000)
    }
    await sub.save()
    res.json({ ok: true, nextChargeAt: sub.nextChargeAt })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Активация Trial через Payme (12500 сум ≈ $1 за 3 дня Standard) ───────
const TRIAL_PRICE = 12500 // сум (~$1)
const TRIAL_DAYS = 3       // 3-day trial
const TRIAL_PLAN = 'standard'

router.post('/payme/trial', auth, async (req, res) => {
  try {
    if (!PAYME_MERCHANT_ID) return res.status(503).json({ message: 'Payme не настроен' })

    // Check if user already had a trial
    const hadTrial = await Subscription.findOne({
      where: { userId: req.user.id, paymentMethod: 'trial' },
    })
    if (hadTrial) return res.status(400).json({ message: 'Пробный период уже использован' })

    const amount = TRIAL_PRICE * 100 // тийин
    const orderId = `trial_${crypto.randomBytes(16).toString('hex')}`

    await PaymeTransaction.create({
      orderId,
      userId: req.user.id,
      plan: TRIAL_PLAN,
      amount,
      state: 0,
    })

    // callback URL берём из Origin (citex.uz / inlibrary.sbs / localhost), не SITE_URL
    const origin = (req.get('Origin') || req.get('Referer') || SITE_URL).replace(/\/$/, '')
    const callbackUrl = `${origin}/checkout/${TRIAL_PLAN}?order_id=${orderId}`
    // save_card=1 → Payme сохранит карту для auto-renew через Receipts API
    const params = `m=${PAYME_MERCHANT_ID};ac.order_id=${orderId};a=${amount};c=${callbackUrl};l=ru;save_card=1`
    const encoded = Buffer.from(params).toString('base64')
    const checkoutUrl = `${PAYME_CHECKOUT_URL}/${encoded}`

    console.log(`[Payme] Trial order: ${orderId}, ${TRIAL_PRICE} sum, userId=${req.user.id}, origin=${origin}`)
    res.json({ orderId, checkoutUrl, trialDays: TRIAL_DAYS })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Ошибка' })
  }
})

// ─── Создание заказа Payme ───────────────────────────────────────────────────
router.post('/payme/order', auth, async (req, res) => {
  try {
    const { plan } = req.body
    if (!['basic', 'standard', 'premium', 'free', 'pro'].includes(plan)) {
      return res.status(400).json({ message: 'Недопустимый тариф' })
    }
    if (!PAYME_MERCHANT_ID) {
      return res.status(503).json({ message: 'Payme не настроен' })
    }

    const price = PLAN_PRICES[plan]
    const amount = price * 100 // сум → тийин
    const orderId = `sub_${crypto.randomBytes(16).toString('hex')}`

    await sequelize.transaction(async (t) => {
      // Очищаем старые pending заказы (старше 1 часа)
      await PaymeTransaction.destroy({
        where: {
          userId: req.user.id,
          state: 0,
          createdAt: { [Op.lt]: new Date(Date.now() - PENDING_ORDER_TTL) },
        },
        transaction: t,
      })

      // Лимит pending заказов на пользователя
      const pendingCount = await PaymeTransaction.count({
        where: { userId: req.user.id, state: 0 },
        transaction: t,
      })
      if (pendingCount >= MAX_PENDING_ORDERS) {
        throw new Error('TOO_MANY_PENDING')
      }

      await PaymeTransaction.create({
        orderId,
        userId: req.user.id,
        plan,
        amount,
        state: 0,
      }, { transaction: t })
    })

    // Формируем URL чекаута Payme — callback на тот домен с которого пришёл юзер
    const origin = (req.get('Origin') || req.get('Referer') || SITE_URL).replace(/\/$/, '')
    const callbackUrl = `${origin}/checkout/${plan}?order_id=${orderId}`
    const params = `m=${PAYME_MERCHANT_ID};ac.order_id=${orderId};a=${amount};c=${callbackUrl};l=ru;save_card=1`
    const encoded = Buffer.from(params).toString('base64')
    const checkoutUrl = `${PAYME_CHECKOUT_URL}/${encoded}`

    console.log(`[Payme] Order created: ${orderId}, plan=${plan}, amount=${amount} tiyin, userId=${req.user.id}`)

    res.json({ orderId, checkoutUrl })
  } catch (error) {
    if (error.message === 'TOO_MANY_PENDING') {
      return res.status(429).json({ message: 'Слишком много незавершённых заказов. Подождите.' })
    }
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// ─── Проверка статуса заказа (polling после оплаты) ──────────────────────────
router.get('/payme/order/:orderId', auth, async (req, res) => {
  try {
    const tx = await PaymeTransaction.findOne({
      where: { orderId: req.params.orderId, userId: req.user.id },
    })
    if (!tx) return res.status(404).json({ message: 'Заказ не найден' })

    res.json({
      orderId: tx.orderId,
      state: tx.state,
      plan: tx.plan,
      amount: Number(tx.amount),
      paid: tx.state === 2,
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
