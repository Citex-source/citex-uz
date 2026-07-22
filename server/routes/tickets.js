import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../config/db.js'
import { auth, admin } from '../middleware/auth.js'
import Ticket from '../models/Ticket.js'
import TicketMessage from '../models/TicketMessage.js'
import User from '../models/User.js'

const router = Router()

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isValidAttachmentUrl(url) {
  if (!url) return true // attachment is optional
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com'
  } catch {
    return false
  }
}

const PRIORITY_BY_PLAN = { none: 'low', free: 'low', basic: 'medium', standard: 'high', pro: 'high', premium: 'urgent' }
const VALID_CATEGORIES = ['technical', 'billing', 'account', 'similarity_appeal', 'other']
const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed']
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent']
const PRIORITY_ORDER = { urgent: 4, high: 3, medium: 2, low: 1 }

function validateSubject(subject) {
  if (!subject || typeof subject !== 'string') return 'Тема обязательна'
  if (subject.trim().length === 0) return 'Тема не может быть пустой'
  if (subject.length > 255) return 'Тема не может быть длиннее 255 символов'
  return null
}

function validateText(text, hasAttachment = false) {
  if (hasAttachment && (!text || !text.trim())) return null // текст необязателен если есть вложение
  if (!text || typeof text !== 'string') return 'Текст сообщения обязателен'
  if (text.trim().length === 0) return 'Текст сообщения не может быть пустым'
  if (text.length > 5000) return 'Текст сообщения не может быть длиннее 5000 символов'
  return null
}

// ═════════════════════════════════════════════════════════════════════════════
// USER ENDPOINTS
// ═════════════════════════════════════════════════════════════════════════════

// POST / — create ticket (no auth required — guests can submit via contact form)
router.post('/', async (req, res) => {
  try {
    const { subject, message, text, category, attachment, attachmentName, email } = req.body
    const body = message || text || ''

    const subjectErr = validateSubject(subject)
    if (subjectErr) return res.status(400).json({ message: subjectErr })

    const textErr = validateText(body, !!attachment)
    if (textErr) return res.status(400).json({ message: textErr })

    if (attachment && !isValidAttachmentUrl(attachment)) {
      return res.status(400).json({ message: 'Недопустимый URL вложения' })
    }

    if (category && !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Недопустимая категория' })
    }

    // Try to resolve user from Authorization header (optional)
    let userId = null
    let plan = 'none'
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (token) {
      try {
        const jwt = (await import('jsonwebtoken')).default
        const { JWT_SECRET } = await import('../config/jwt.js')
        const { id } = jwt.verify(token, JWT_SECRET)
        const user = await User.findByPk(id)
        if (user) { userId = user.id; plan = user.subscriptionPlan || 'none' }
      } catch { /* guest submission */ }
    }
    const priority = PRIORITY_BY_PLAN[plan] || 'low'

    const result = await sequelize.transaction(async (t) => {
      const ticket = await Ticket.create({
        userId,
        subject: subject.trim(),
        status: 'open',
        priority,
        category: category || 'other',
        email: email || null,
      }, { transaction: t })

      const ticketMessage = await TicketMessage.create({
        ticketId: ticket.id,
        userId,
        text: body.trim(),
        isStaff: false,
        attachment: attachment || null,
        attachmentName: attachmentName || null,
      }, { transaction: t })

      return { ticket, ticketMessage }
    })

    res.status(201).json(result.ticket)
  } catch (err) {
    console.error('[Tickets] Create error:', err.message)
    res.status(500).json({ message: 'Не удалось создать тикет' })
  }
})

// GET /my — list user's own tickets
router.get('/my', auth, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20))
    const offset = (page - 1) * limit

    const { count, rows } = await Ticket.findAndCountAll({
      where: { userId: req.user.id },
      order: [['updatedAt', 'DESC']],
      limit,
      offset,
      include: [{
        model: TicketMessage,
        attributes: ['id', 'text', 'isStaff', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit: 1,
        separate: true,
      }],
    })

    // Attach latest message preview
    const tickets = rows.map((t) => {
      const data = t.toJSON()
      const latest = data.TicketMessages?.[0]
      data.latestMessage = latest
        ? { text: latest.text.substring(0, 200), isStaff: latest.isStaff, createdAt: latest.createdAt }
        : null
      delete data.TicketMessages
      return data
    })

    res.json({ tickets, total: count, page, totalPages: Math.ceil(count / limit) })
  } catch (err) {
    console.error('[Tickets] List my error:', err.message)
    res.status(500).json({ message: 'Не удалось загрузить тикеты' })
  }
})

// GET /stats — admin stats (must be before /:id to avoid conflict)
router.get('/stats', auth, admin, async (req, res) => {
  try {
    const counts = await Ticket.findAll({
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['status'],
      raw: true,
    })

    const stats = { open: 0, in_progress: 0, resolved: 0, closed: 0 }
    for (const row of counts) {
      stats[row.status] = parseInt(row.count, 10)
    }

    res.json(stats)
  } catch (err) {
    console.error('[Tickets] Stats error:', err.message)
    res.status(500).json({ message: 'Не удалось загрузить статистику' })
  }
})

// GET /:id — ticket detail with all messages
router.get('/:id', auth, async (req, res) => {
  try {
    const ticket = await Ticket.findByPk(req.params.id, {
      include: [
        {
          model: TicketMessage,
          include: [{ model: User, attributes: ['id', 'name', 'avatar', 'role'] }],
          order: [['createdAt', 'ASC']],
        },
        { model: User, attributes: ['id', 'name', 'email', 'avatar'] },
      ],
      order: [[TicketMessage, 'createdAt', 'ASC']],
    })

    if (!ticket) return res.status(404).json({ message: 'Тикет не найден' })

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin'
    if (ticket.userId !== req.user.id && !isAdmin) {
      return res.status(403).json({ message: 'Доступ запрещён' })
    }

    res.json(ticket)
  } catch (err) {
    console.error('[Tickets] Detail error:', err.message)
    res.status(500).json({ message: 'Не удалось загрузить тикет' })
  }
})

// POST /:id/message — user adds message
router.post('/:id/message', auth, async (req, res) => {
  try {
    const { text, attachment, attachmentName } = req.body
    const textErr = validateText(text, !!attachment)
    if (textErr) return res.status(400).json({ message: textErr })

    if (attachment && !isValidAttachmentUrl(attachment)) {
      return res.status(400).json({ message: 'Недопустимый URL вложения' })
    }

    const ticket = await Ticket.findByPk(req.params.id)
    if (!ticket) return res.status(404).json({ message: 'Тикет не найден' })
    if (ticket.userId !== req.user.id) return res.status(403).json({ message: 'Доступ запрещён' })
    if (ticket.status === 'closed') return res.status(400).json({ message: 'Тикет закрыт' })

    const result = await sequelize.transaction(async (t) => {
      const msg = await TicketMessage.create({
        ticketId: ticket.id,
        userId: req.user.id,
        text: text.trim(),
        isStaff: false,
        attachment: attachment || null,
        attachmentName: attachmentName || null,
      }, { transaction: t })

      // Reopen if was resolved
      const updates = { updatedAt: new Date() }
      if (ticket.status === 'resolved') updates.status = 'open'
      await ticket.update(updates, { transaction: t })

      return msg
    })

    res.status(201).json(result)
  } catch (err) {
    console.error('[Tickets] User message error:', err.message)
    res.status(500).json({ message: 'Не удалось отправить сообщение' })
  }
})

// ═════════════════════════════════════════════════════════════════════════════
// ADMIN ENDPOINTS
// ═════════════════════════════════════════════════════════════════════════════

// GET / — list all tickets (admin)
router.get('/', auth, admin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20))
    const offset = (page - 1) * limit

    const where = {}
    if (req.query.status && VALID_STATUSES.includes(req.query.status)) {
      where.status = req.query.status
    }
    if (req.query.priority && VALID_PRIORITIES.includes(req.query.priority)) {
      where.priority = req.query.priority
    }

    const { count, rows } = await Ticket.findAndCountAll({
      where,
      include: [
        { model: User, attributes: ['id', 'name', 'email', 'avatar'] },
        {
          model: TicketMessage,
          attributes: ['id', 'text', 'isStaff', 'createdAt'],
          order: [['createdAt', 'DESC']],
          limit: 1,
          separate: true,
        },
      ],
      order: [
        [sequelize.fn('FIELD', sequelize.col('Ticket.priority'), 'urgent', 'high', 'medium', 'low'), 'ASC'],
        ['updatedAt', 'DESC'],
      ],
      limit,
      offset,
    })

    const tickets = rows.map((t) => {
      const data = t.toJSON()
      const latest = data.TicketMessages?.[0]
      data.latestMessage = latest
        ? { text: latest.text.substring(0, 200), isStaff: latest.isStaff, createdAt: latest.createdAt }
        : null
      delete data.TicketMessages
      return data
    })

    res.json({ tickets, total: count, page, totalPages: Math.ceil(count / limit) })
  } catch (err) {
    console.error('[Tickets] Admin list error:', err.message)
    res.status(500).json({ message: 'Не удалось загрузить тикеты' })
  }
})

// PUT /:id/status — change ticket status (admin)
router.put('/:id/status', auth, admin, async (req, res) => {
  try {
    const { status } = req.body
    if (!status || !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Недопустимый статус' })
    }

    const ticket = await Ticket.findByPk(req.params.id)
    if (!ticket) return res.status(404).json({ message: 'Тикет не найден' })

    await ticket.update({ status })
    res.json(ticket)
  } catch (err) {
    console.error('[Tickets] Status update error:', err.message)
    res.status(500).json({ message: 'Не удалось обновить статус' })
  }
})

// POST /:id/reply — admin reply
router.post('/:id/reply', auth, admin, async (req, res) => {
  try {
    const { text, attachment, attachmentName } = req.body
    const textErr = validateText(text, !!attachment)
    if (textErr) return res.status(400).json({ message: textErr })

    if (attachment && !isValidAttachmentUrl(attachment)) {
      return res.status(400).json({ message: 'Недопустимый URL вложения' })
    }

    const ticket = await Ticket.findByPk(req.params.id)
    if (!ticket) return res.status(404).json({ message: 'Тикет не найден' })

    const result = await sequelize.transaction(async (t) => {
      const msg = await TicketMessage.create({
        ticketId: ticket.id,
        userId: req.user.id,
        text: text.trim(),
        isStaff: true,
        attachment: attachment || null,
        attachmentName: attachmentName || null,
      }, { transaction: t })

      // Auto-set to in_progress if was open
      const updates = { updatedAt: new Date() }
      if (ticket.status === 'open') updates.status = 'in_progress'
      await ticket.update(updates, { transaction: t })

      return msg
    })

    res.status(201).json(result)
  } catch (err) {
    console.error('[Tickets] Admin reply error:', err.message)
    res.status(500).json({ message: 'Не удалось отправить ответ' })
  }
})

export default router
