import { Router } from 'express'
import Subscriber from '../models/Subscriber.js'
import { auth, admin } from '../middleware/auth.js'
import { sendNewsletter } from '../utils/email.js'

const router = Router()

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Public: subscribe
router.post('/', async (req, res) => {
  try {
    const { email } = req.body
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'Укажите корректный email' })
    }
    const existing = await Subscriber.findOne({ where: { email } })
    if (existing) {
      if (!existing.active) {
        await existing.update({ active: true })
      }
      return res.json({ message: 'Спасибо за подписку' })
    }
    await Subscriber.create({ email })
    res.json({ message: 'Спасибо за подписку' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Public: unsubscribe (rate limited — requires valid email format)
router.delete('/:email', async (req, res) => {
  try {
    const email = req.params.email
    if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
      return res.status(400).json({ message: 'Некорректный email' })
    }
    const sub = await Subscriber.findOne({ where: { email } })
    if (sub) await sub.update({ active: false })
    // Always return success to prevent email enumeration
    res.json({ message: 'Вы отписались от рассылки' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: list subscribers
router.get('/', auth, admin, async (req, res) => {
  try {
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50))
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1)
    const { count: total, rows: subscribers } = await Subscriber.findAndCountAll({
      order: [['createdAt', 'DESC']],
      offset: (pageNum - 1) * limitNum,
      limit: limitNum,
    })
    res.json({ subscribers, total, page: pageNum, pages: Math.ceil(total / limitNum) })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Admin: send newsletter to all active subscribers
router.post('/broadcast', auth, admin, async (req, res) => {
  try {
    const { subject, message } = req.body || {}
    if (!subject || !String(subject).trim()) return res.status(400).json({ message: 'Укажите тему письма' })
    if (!message || String(message).trim().length < 5) return res.status(400).json({ message: 'Текст рассылки слишком короткий' })
    const subs = await Subscriber.findAll({ where: { active: true }, attributes: ['email'] })
    const emails = subs.map(s => s.email).filter(Boolean)
    if (emails.length === 0) return res.status(400).json({ message: 'Нет активных подписчиков' })
    const bodyHtml = String(message).trim()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>')
    const result = await sendNewsletter(emails, String(subject).trim(), bodyHtml)
    res.json({ message: `Отправлено ${result.sent} из ${result.total}${result.failed ? `, ошибок ${result.failed}` : ''}`, ...result })
  } catch (error) {
    console.error('[broadcast]', error)
    res.status(500).json({ message: 'Ошибка отправки рассылки' })
  }
})

// Admin: delete subscriber
router.delete('/admin/:id', auth, admin, async (req, res) => {
  try {
    const sub = await Subscriber.findByPk(req.params.id)
    if (!sub) return res.status(404).json({ message: 'Не найден' })
    await sub.destroy()
    res.json({ message: 'Удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
