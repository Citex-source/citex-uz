import { sequelize } from '../config/db.js'
import Subscription from '../models/Subscription.js'
import User from '../models/User.js'

// Цены в сумах (единый источник — синхронно с subscriptions.js)
const PLAN_PRICES = { basic: 9900, standard: 199000, premium: 412000, free: 0, pro: 288000 }

// Активация подписки после успешной оплаты (Click / Cryptomus).
// Крипта и Click без сохранённой карты → autoRenew=false (юзер продлевает вручную).
export async function activateSubscription({ userId, plan, isTrial = false, paymentMethod, priceValue }, existingTransaction) {
  const run = async (t) => {
    const endDate = new Date()
    if (isTrial) endDate.setDate(endDate.getDate() + 3)  // триал 3 дня тестовых
    else endDate.setMonth(endDate.getMonth() + 1)          // обычная подписка 30 дней

    // Деактивируем предыдущие активные подписки
    await Subscription.update(
      { status: 'cancelled' },
      { where: { userId, status: 'active' }, transaction: t }
    )

    await Subscription.create({
      userId,
      plan,
      price: priceValue != null ? priceValue : (PLAN_PRICES[plan] || 0),
      paymentMethod,
      startDate: new Date(),
      endDate,
      status: 'active',
      autoRenew: false,
      nextChargeAt: null,
      nextChargeAmount: null,
      renewAttempts: 0,
    }, { transaction: t })

    await User.update(
      { subscriptionPlan: plan, subscriptionStatus: 'active', subscriptionExpiresAt: endDate },
      { where: { id: userId }, transaction: t }
    )
    console.log(`[${paymentMethod}] Sub activated: userId=${userId}, plan=${plan}, until ${endDate.toISOString()}`)
  }
  if (existingTransaction) await run(existingTransaction)
  else await sequelize.transaction(run)
}
