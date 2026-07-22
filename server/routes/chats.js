import { Router } from 'express'
import Chat from '../models/Chat.js'
import ChatMessage from '../models/ChatMessage.js'
import { auth } from '../middleware/auth.js'
import { canUseChat } from '../utils/planLimits.js'

const router = Router()

const requireChat = (req, res, next) => {
  if (!canUseChat(req.user)) {
    return res.status(403).json({ message: 'Для доступа к чатам необходима подписка' })
  }
  next()
}

// Список чатов пользователя
router.get('/', auth, requireChat, async (req, res) => {
  try {
    const chats = await Chat.findAll({
      where: { userId: req.user.id },
      order: [['updatedAt', 'DESC']],
      limit: 50,
    })
    res.json(chats)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Создать новый чат
router.post('/', auth, requireChat, async (req, res) => {
  try {
    const articleId = req.body.articleId ? parseInt(req.body.articleId, 10) : null
    if (articleId !== null && (isNaN(articleId) || articleId <= 0)) {
      return res.status(400).json({ message: 'Некорректный articleId' })
    }
    const chat = await Chat.create({
      userId: req.user.id,
      title: (req.body.title || 'Новый чат').slice(0, 100),
      articleId,
    })
    res.status(201).json(chat)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Получить сообщения чата
router.get('/:id/messages', auth, requireChat, async (req, res) => {
  try {
    const chat = await Chat.findOne({ where: { id: req.params.id, userId: req.user.id } })
    if (!chat) return res.status(404).json({ message: 'Чат не найден' })

    const messages = await ChatMessage.findAll({
      where: { chatId: chat.id },
      order: [['createdAt', 'ASC']],
      limit: 500,
    })
    res.json({ chat, messages })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Сохранить сообщение в чат
router.post('/:id/messages', auth, requireChat, async (req, res) => {
  try {
    const chat = await Chat.findOne({ where: { id: req.params.id, userId: req.user.id } })
    if (!chat) return res.status(404).json({ message: 'Чат не найден' })

    const { role, text, sources, tookMs } = req.body
    if (role !== 'user') return res.status(400).json({ message: 'Некорректная роль' })
    if (!text || typeof text !== 'string' || text.length > 10000) {
      return res.status(400).json({ message: 'Текст сообщения обязателен и не должен превышать 10000 символов' })
    }
    // Strip HTML tags to prevent stored XSS
    const safeText = text.replace(/<[^>]*>/g, '')
    const msg = await ChatMessage.create({
      chatId: chat.id,
      role,
      text: safeText,
      sources: sources || null,
      tookMs: tookMs || null,
    })

    // Обновить заголовок чата по первому сообщению пользователя
    if (role === 'user' && chat.title === 'Новый чат') {
      await chat.update({ title: text.slice(0, 100) })
    }

    // Обновить updatedAt чата
    chat.changed('updatedAt', true)
    await chat.save()

    res.status(201).json(msg)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Удалить чат
router.delete('/:id', auth, requireChat, async (req, res) => {
  try {
    const chat = await Chat.findOne({ where: { id: req.params.id, userId: req.user.id } })
    if (!chat) return res.status(404).json({ message: 'Чат не найден' })
    await chat.destroy()
    res.json({ message: 'Чат удалён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
