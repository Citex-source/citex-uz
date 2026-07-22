import jwt from 'jsonwebtoken'
import { JWT_SECRET } from '../config/jwt.js'
import User from '../models/User.js'

// Simple in-memory user cache (TTL 2 min, max 500)
const userCache = new Map()
const CACHE_TTL = 2 * 60 * 1000
const CACHE_MAX = 500

function getCachedUser(id) {
  const entry = userCache.get(id)
  if (!entry) return null
  if (Date.now() - entry.ts > CACHE_TTL) { userCache.delete(id); return null }
  return entry.user
}

function setCachedUser(user) {
  if (userCache.size >= CACHE_MAX) {
    const oldest = userCache.keys().next().value
    userCache.delete(oldest)
  }
  userCache.set(user.id, { user, ts: Date.now() })
}

export function invalidateUserCache(userId) {
  userCache.delete(userId)
}

export const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (!token) return res.status(401).json({ message: 'Нет токена авторизации' })

    const decoded = jwt.verify(token, JWT_SECRET)

    let user = getCachedUser(decoded.id)
    if (!user) {
      user = await User.findByPk(decoded.id)
      if (!user) return res.status(401).json({ message: 'Пользователь не найден' })
      setCachedUser(user)
    }

    if (decoded.tokenVersion !== undefined && decoded.tokenVersion !== user.tokenVersion) {
      invalidateUserCache(decoded.id)
      return res.status(401).json({ message: 'Токен недействителен. Войдите заново' })
    }

    if (user.banned) {
      return res.status(403).json({ message: 'Аккаунт заблокирован' })
    }

    req.user = user
    next()
  } catch (error) {
    res.status(401).json({ message: 'Недействительный токен' })
  }
}

export const optionalAuth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (!token) return next()
    const decoded = jwt.verify(token, JWT_SECRET)

    let user = getCachedUser(decoded.id)
    if (!user) {
      user = await User.findByPk(decoded.id)
      if (user) setCachedUser(user)
    }

    if (user && decoded.tokenVersion !== undefined && decoded.tokenVersion === user.tokenVersion) {
      req.user = user
    }
    next()
  } catch {
    next()
  }
}

export const admin = (req, res, next) => {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'superadmin')) {
    return res.status(403).json({ message: 'Доступ запрещён' })
  }
  next()
}

export const superadmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Доступ запрещён' })
  }
  next()
}
