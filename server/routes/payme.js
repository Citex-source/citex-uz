import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../config/db.js'
import PaymeTransaction from '../models/PaymeTransaction.js'
import Subscription from '../models/Subscription.js'
import User from '../models/User.js'

const router = Router()

const PAYME_TEST_MODE = String(process.env.PAYME_TEST_MODE).toLowerCase() === 'true'
const currentKey = PAYME_TEST_MODE
  ? (process.env.PAYME_TEST_KEY || '')
  : (process.env.PAYME_KEY || '')
// Принимаем ОБА ключа (прод + тест) — чтобы активация/протокол-проверка Payme прошла
// независимо от того, каким ключом каса бьёт по эндпоинту. Оба секретны → безопасно.
const acceptedKeys = [process.env.PAYME_KEY, process.env.PAYME_TEST_KEY].filter(k => k && k.length > 0)
if (acceptedKeys.length === 0) {
  console.error(`[Payme] FATAL: ни PAYME_KEY, ни PAYME_TEST_KEY не заданы — все вебхуки будут отклонены.`)
}

const TRANSACTION_TIMEOUT = 43200000 // 12 часов (43 200 000 мс) — по документации Payme

// --- Авторизация: Basic Auth, login=Paycom, password=ключ мерчанта ---
function checkAuth(req) {
  const authHeader = req.headers.authorization || ''
  if (!authHeader.startsWith('Basic ')) return false
  const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf-8')
  const [login, key] = decoded.split(':')
  return login === 'Paycom' && acceptedKeys.includes(key)
}

// --- Формат ошибки по спецификации Payme (code + message{ru,uz,en} + data) ---
function errorResponse(id, code, messageRu, messageUz, messageEn, data) {
  return {
    id,
    error: {
      code,
      message: { ru: messageRu, uz: messageUz || messageRu, en: messageEn || messageRu },
      ...(data !== undefined ? { data } : {}),
    },
  }
}

// --- HTTP метод должен быть POST ---
router.all('/', async (req, res) => {
  // По документации: если метод не POST — ошибка -32300
  if (req.method !== 'POST') {
    return res.json(errorResponse(null, -32300, 'Метод запроса должен быть POST', 'So\'rov metodi POST bo\'lishi kerak', 'Request method must be POST'))
  }

  const { id, method, params } = req.body

  // Валидация JSON-RPC полей — ошибка -32600
  if (!method || !id) {
    return res.json(errorResponse(id || null, -32600, 'Некорректный RPC запрос', 'Noto\'g\'ri RPC so\'rov', 'Invalid RPC request'))
  }

  console.log(`[Payme] ${method}`, JSON.stringify(params || {}).slice(0, 300))

  // Авторизация — ошибка -32504
  if (!checkAuth(req)) {
    console.log('[Payme] AUTH FAILED')
    return res.json(errorResponse(id, -32504, 'Неверный ключ авторизации', 'Avtorizatsiya kaliti noto\'g\'ri', 'Invalid authorization key'))
  }

  try {
    let result
    switch (method) {
      case 'CheckPerformTransaction':
        result = await handleCheckPerform(id, params)
        break
      case 'CreateTransaction':
        result = await handleCreate(id, params)
        break
      case 'PerformTransaction':
        result = await handlePerform(id, params)
        break
      case 'CancelTransaction':
        result = await handleCancel(id, params)
        break
      case 'CheckTransaction':
        result = await handleCheck(id, params)
        break
      case 'GetStatement':
        result = await handleStatement(id, params)
        break
      default:
        // Метод не найден — ошибка -32601
        result = errorResponse(id, -32601, 'Метод не найден', 'Metod topilmadi', 'Method not found')
    }
    return res.json(result)
  } catch (err) {
    console.error('[Payme] System error:', err)
    // Системная ошибка — -32400
    return res.json(errorResponse(id, -32400, 'Системная ошибка', 'Tizim xatosi', 'System error'))
  }
})

// ─── 1. CheckPerformTransaction ──────────────────────────────────────────────
// Проверяет возможность создания транзакции.
// Params: amount (в тийинах), account (объект с order_id)
// Возвращает: { allow: true } или ошибку
async function handleCheckPerform(id, params) {
  const orderId = params?.account?.order_id
  if (!orderId) {
    return errorResponse(id, -31050, 'Заказ не указан', 'Buyurtma ko\'rsatilmagan', 'Order not specified', 'order_id')
  }

  const tx = await PaymeTransaction.findOne({ where: { orderId } })
  if (!tx) {
    return errorResponse(id, -31050, 'Заказ не найден', 'Buyurtma topilmadi', 'Order not found', 'order_id')
  }

  // Заказ уже оплачен или отменён
  if (tx.state !== 0 && tx.state !== 1) {
    return errorResponse(id, -31050, 'Заказ уже обработан', 'Buyurtma allaqachon qayta ishlangan', 'Order already processed', 'order_id')
  }

  // Проверка суммы — ошибка -31001
  if (params.amount !== Number(tx.amount)) {
    return errorResponse(id, -31001, 'Неверная сумма', 'Noto\'g\'ri summa', 'Invalid amount')
  }

  return { id, result: { allow: true } }
}

// ─── 2. CreateTransaction ────────────────────────────────────────────────────
// Создаёт финансовую транзакцию.
// Params: id (Payme ID), time (мс), amount (тийин), account (order_id)
async function handleCreate(id, params) {
  const orderId = params?.account?.order_id
  const paymeId = params?.id
  const paymeTime = params?.time

  if (!paymeId || !paymeTime) {
    return errorResponse(id, -32600, 'Отсутствуют обязательные поля', 'Majburiy maydonlar yo\'q', 'Missing required fields')
  }
  if (typeof paymeId !== 'string' || paymeId.length > 50) {
    return errorResponse(id, -32600, 'Некорректный формат ID транзакции', 'Tranzaksiya ID formati noto\'g\'ri', 'Invalid transaction ID format')
  }

  return await sequelize.transaction(async (t) => {
    const tx = await PaymeTransaction.findOne({ where: { orderId }, lock: true, transaction: t })
    if (!tx) {
      return errorResponse(id, -31050, 'Заказ не найден', 'Buyurtma topilmadi', 'Order not found', 'order_id')
    }

    // Проверка суммы
    if (params.amount !== Number(tx.amount)) {
      return errorResponse(id, -31001, 'Неверная сумма', 'Noto\'g\'ri summa', 'Invalid amount')
    }

    // Если транзакция с таким paymeId уже существует
    if (tx.paymeId && tx.paymeId === paymeId) {
      // Проверяем таймаут
      if (tx.state === 1 && Date.now() - tx.createTime > TRANSACTION_TIMEOUT) {
        await tx.update({ state: -1, reason: 4, cancelTime: Date.now() }, { transaction: t })
        return errorResponse(id, -31008, 'Транзакция просрочена', 'Tranzaksiya muddati o\'tgan', 'Transaction timed out')
      }
      if (tx.state === 1) {
        return { id, result: { create_time: Number(tx.createTime), transaction: String(tx.id), state: tx.state } }
      }
      // Состояние не 1 — операция невозможна
      return errorResponse(id, -31008, 'Невозможно выполнить операцию', 'Operatsiyani bajarib bo\'lmaydi', 'Cannot perform operation')
    }

    // Если заказ уже привязан к другой Payme-транзакции
    if (tx.paymeId && tx.paymeId !== paymeId) {
      if (tx.state === 1 && Date.now() - tx.createTime > TRANSACTION_TIMEOUT) {
        // Предыдущая транзакция просрочена — отменяем и разрешаем новую
        await tx.update({ state: -1, reason: 4, cancelTime: Date.now(), paymeId: null }, { transaction: t })
      } else if (tx.state === 1) {
        return errorResponse(id, -31050, 'Заказ уже привязан к другой транзакции', 'Buyurtma boshqa tranzaksiyaga bog\'langan', 'Order already linked to another transaction', 'order_id')
      }
    }

    if (tx.state !== 0) {
      return errorResponse(id, -31008, 'Заказ уже обработан', 'Buyurtma allaqachon qayta ishlangan', 'Order already processed')
    }

    const createTime = Date.now()
    await tx.update({ paymeId, state: 1, createTime }, { transaction: t })

    return { id, result: { create_time: createTime, transaction: String(tx.id), state: 1 } }
  })
}

// ─── 3. PerformTransaction ───────────────────────────────────────────────────
// Проводит (подтверждает) транзакцию — зачисление денег.
// Params: id (Payme transaction ID)
async function handlePerform(id, params) {
  if (!params?.id || typeof params.id !== 'string') {
    return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
  }
  return await sequelize.transaction(async (t) => {
    const tx = await PaymeTransaction.findOne({ where: { paymeId: params.id }, lock: true, transaction: t })
    if (!tx) {
      return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
    }

    // Если уже выполнена — проверяем, что подписка создана (защита от partial failure)
    if (tx.state === 2) {
      const hasSub = await Subscription.findOne({
        where: { userId: tx.userId, paymentMethod: 'payme', status: 'active' },
        transaction: t,
      })
      if (!hasSub) {
        console.log(`[Payme] Retry subscription activation for tx ${tx.id} (partial failure recovery)`)
        await activateSubscription(tx, t)
      }
      return { id, result: { transaction: String(tx.id), perform_time: Number(tx.performTime), state: 2 } }
    }

    if (tx.state !== 1) {
      return errorResponse(id, -31008, 'Невозможно выполнить операцию', 'Operatsiyani bajarib bo\'lmaydi', 'Cannot perform operation')
    }

    // Проверка таймаута
    if (Date.now() - tx.createTime > TRANSACTION_TIMEOUT) {
      await tx.update({ state: -1, reason: 4, cancelTime: Date.now() }, { transaction: t })
      return errorResponse(id, -31008, 'Транзакция просрочена', 'Tranzaksiya muddati o\'tgan', 'Transaction timed out')
    }

    const performTime = Date.now()
    await tx.update({ state: 2, performTime }, { transaction: t })

    // Активация подписки
    await activateSubscription(tx, t)

    return { id, result: { transaction: String(tx.id), perform_time: performTime, state: 2 } }
  })
}

// ─── 4. CancelTransaction ───────────────────────────────────────────────────
// Отмена транзакции. reason — код причины.
// state 1 → -1 (отмена до оплаты)
// state 2 → -2 (отмена после оплаты / возврат)
async function handleCancel(id, params) {
  if (!params?.id || typeof params.id !== 'string') {
    return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
  }
  return await sequelize.transaction(async (t) => {
    const tx = await PaymeTransaction.findOne({ where: { paymeId: params.id }, lock: true, transaction: t })
    if (!tx) {
      return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
    }

    const reason = params?.reason || null
    const cancelTime = Date.now()

    // Уже отменена — возвращаем текущее состояние (идемпотентность)
    if (tx.state === -1 || tx.state === -2) {
      return { id, result: { transaction: String(tx.id), cancel_time: Number(tx.cancelTime), state: tx.state } }
    }

    // Создана, но не проведена — отменяем
    if (tx.state === 1) {
      await tx.update({ state: -1, reason, cancelTime }, { transaction: t })
      return { id, result: { transaction: String(tx.id), cancel_time: cancelTime, state: -1 } }
    }

    // Проведена — отменяем с возвратом
    if (tx.state === 2) {
      await tx.update({ state: -2, reason, cancelTime }, { transaction: t })
      await deactivateSubscription(tx, t)
      return { id, result: { transaction: String(tx.id), cancel_time: cancelTime, state: -2 } }
    }

    // Состояние 0 или другое неизвестное
    return errorResponse(id, -31007, 'Невозможно отменить транзакцию', 'Tranzaksiyani bekor qilib bo\'lmaydi', 'Cannot cancel transaction')
  })
}

// ─── 5. CheckTransaction ─────────────────────────────────────────────────────
// Проверка состояния транзакции.
// Возвращает: create_time, perform_time, cancel_time, transaction, state, reason
async function handleCheck(id, params) {
  if (!params?.id || typeof params.id !== 'string') {
    return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
  }
  const tx = await PaymeTransaction.findOne({ where: { paymeId: params.id } })
  if (!tx) {
    return errorResponse(id, -31003, 'Транзакция не найдена', 'Tranzaksiya topilmadi', 'Transaction not found')
  }

  return {
    id,
    result: {
      create_time: Number(tx.createTime) || 0,
      perform_time: Number(tx.performTime) || 0,
      cancel_time: Number(tx.cancelTime) || 0,
      transaction: String(tx.id),
      state: tx.state,
      reason: tx.reason || null,
    },
  }
}

// ─── 6. GetStatement ─────────────────────────────────────────────────────────
// Список транзакций за период. Params: from, to (timestamps в мс)
// Возвращает транзакции где CreateTransaction был успешно вызван.
// Сортировка по дате создания в порядке возрастания.
async function handleStatement(id, params) {
  const from = params?.from
  const to = params?.to

  if (from === undefined || to === undefined || typeof from !== 'number' || typeof to !== 'number') {
    return errorResponse(id, -32600, 'Укажите период (from, to)', 'Davrni ko\'rsating (from, to)', 'Specify period (from, to)')
  }
  if (from >= to) {
    return errorResponse(id, -32600, 'Параметр from должен быть меньше to', 'from parametri to dan kichik bo\'lishi kerak', 'Parameter from must be less than to')
  }

  const txs = await PaymeTransaction.findAll({
    where: {
      createTime: { [Op.gte]: from, [Op.lte]: to },
      paymeId: { [Op.ne]: null },
    },
    order: [['createTime', 'ASC']],
    limit: 1000,
  })

  const transactions = txs.map(tx => ({
    id: tx.paymeId,
    time: Number(tx.createTime),
    amount: Number(tx.amount),
    account: { order_id: tx.orderId },
    create_time: Number(tx.createTime) || 0,
    perform_time: Number(tx.performTime) || 0,
    cancel_time: Number(tx.cancelTime) || 0,
    transaction: String(tx.id),
    state: tx.state,
    reason: tx.reason || null,
  }))

  return { id, result: { transactions } }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function activateSubscription(tx, existingTransaction) {
  const run = async (t) => {
    const isTrial = tx.orderId?.startsWith('trial_')
    const endDate = new Date()
    if (isTrial) {
      endDate.setDate(endDate.getDate() + 3) // 3-day trial ($1)
    } else {
      endDate.setMonth(endDate.getMonth() + 1) // 30 days regular
    }

    // Деактивируем предыдущие активные подписки этого пользователя
    await Subscription.update(
      { status: 'cancelled' },
      { where: { userId: tx.userId, status: 'active' }, transaction: t }
    )

    // Auto-renew параметры
    // Trial → next charge = Standard месячный (64 000 UZS)
    // Regular → next charge = тот же план через 30 дней
    const PLAN_PRICES = { basic: 9900, standard: 199000, premium: 412000, free: 0, pro: 288000 }
    const nextAmount = isTrial
      ? (PLAN_PRICES.standard * 100)            // тийин
      : ((PLAN_PRICES[tx.plan] || PLAN_PRICES.standard) * 100)
    const nextChargeAt = new Date(endDate.getTime() - 24 * 3600 * 1000)  // за сутки до конца

    await Subscription.create({
      userId: tx.userId,
      plan: tx.plan,
      price: Number(tx.amount) / 100,
      paymentMethod: isTrial ? 'trial' : 'payme',
      startDate: new Date(),
      endDate,
      status: 'active',
      autoRenew: true,
      nextChargeAt,
      nextChargeAmount: nextAmount,
      renewAttempts: 0,
    }, { transaction: t })

    await User.update(
      { subscriptionPlan: tx.plan, subscriptionStatus: 'active', subscriptionExpiresAt: endDate },
      { where: { id: tx.userId }, transaction: t }
    )

    if (isTrial) console.log(`[Payme] Trial activated: userId=${tx.userId}, plan=${tx.plan}, 3d, next charge ${nextChargeAt.toISOString()} (${nextAmount/100} sum)`)
    else console.log(`[Payme] Sub activated: userId=${tx.userId}, plan=${tx.plan}, 30d`)
  }

  if (existingTransaction) {
    await run(existingTransaction)
  } else {
    await sequelize.transaction(run)
  }
}

async function deactivateSubscription(tx, existingTransaction) {
  const run = async (t) => {
    await Subscription.update(
      { status: 'cancelled' },
      { where: { userId: tx.userId, status: 'active' }, transaction: t }
    )

    await User.update(
      { subscriptionPlan: 'none', subscriptionStatus: 'cancelled', subscriptionExpiresAt: null },
      { where: { id: tx.userId }, transaction: t }
    )
  }

  if (existingTransaction) {
    await run(existingTransaction)
  } else {
    await sequelize.transaction(run)
  }
}

export default router
