import { Router } from 'express'
import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import { Op } from 'sequelize'
import User from '../models/User.js'
import ActivityLog from '../models/ActivityLog.js'
import ConsentLog from '../models/ConsentLog.js'
import { JWT_SECRET, JWT_EXPIRE } from '../config/jwt.js'
import { auth, invalidateUserCache } from '../middleware/auth.js'
import { sendVerificationCode, sendResetCode, sendPasswordChangeCode, normalizeEmail } from '../utils/email.js'
import { OAuth2Client } from 'google-auth-library'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const router = Router()

// === Google OAuth ============================================================
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null

// === Apple Sign In ===========================================================
// APPLE_CLIENT_ID — Services ID (web) и/или bundle ID (iOS), через запятую (это aud токена).
const APPLE_CLIENT_ID = process.env.APPLE_CLIENT_ID || ''
const appleAudiences = APPLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean)
// JWKS Apple — ключи тянутся и кэшируются при первой верификации.
const appleJwks = appleAudiences.length ? createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')) : null

/**
 * POST /api/auth/google
 *  Принимает { credential: <id_token из Google Identity Services> }
 *  → верифицирует через google-auth-library
 *  → находит / создаёт User (email matched: link; новый: provider=google, password=null)
 *  → возвращает { user, token } — как обычный login
 */
router.post('/google', async (req, res) => {
  try {
    if (!googleClient) {
      return res.status(503).json({ message: 'Google OAuth не настроен на сервере' })
    }
    const { credential, marketingConsent, consentVersion } = req.body
    if (!credential) {
      return res.status(400).json({ message: 'Нет credential (id_token)' })
    }

    // Верификация id_token у Google
    let payload
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: GOOGLE_CLIENT_ID,
      })
      payload = ticket.getPayload()
    } catch (e) {
      console.error('[GoogleOAuth] verifyIdToken failed:', e.message)
      return res.status(401).json({ message: 'Неверный Google токен' })
    }

    // payload содержит: sub (Google user ID), email, email_verified, name, picture, locale
    const googleId = payload.sub
    const email = normalizeEmail(payload.email || '')
    if (!email) return res.status(400).json({ message: 'Google не вернул email' })
    if (payload.email_verified !== true) {
      return res.status(403).json({ message: 'Email не подтверждён в Google' })
    }

    // 1. Найти по googleId
    let user = await User.findOne({ where: { googleId } })
    // 2. Иначе найти по email (link existing account)
    if (!user) {
      user = await User.findOne({ where: { email } })
      if (user) {
        // привязываем Google к существующему акку
        user.googleId = googleId
        user.provider = 'google'
        if (!user.avatar && payload.picture) user.avatar = payload.picture
        if (!user.emailVerified) user.emailVerified = true
        await user.save()
      }
    }
    // 3. Создаём нового user'а
    let isNewUser = false
    if (!user) {
      isNewUser = true
      user = await User.create({
        name: payload.name || email.split('@')[0],
        email,
        password: null,                // нет пароля — login только через Google
        googleId,
        provider: 'google',
        avatar: payload.picture || '',
        emailVerified: true,           // подтверждён Google'ом
        role: 'user',
        marketingConsent: !!marketingConsent,
      })
    }

    const token = generateToken(user.id, user.role, user.tokenVersion)
    await ActivityLog.create({
      userId: user.id, userName: user.name,
      action: 'login_google', target: 'user',
    }).catch(() => {})

    // Фиксация согласий при регистрации через Google (подтверждено в окне на клиенте) — Согласие §6.1
    if (isNewUser) {
      try {
        const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || ''
        const ua = String(req.headers['user-agent'] || '').slice(0, 500)
        const version = String(consentVersion || '').slice(0, 32)
        await ConsentLog.create({ userId: user.id, type: 'account', version, granted: true,
          categories: JSON.stringify({ terms: true, privacy: true, dataProcessing: true, crossBorder: true, via: 'google' }), ip, userAgent: ua })
        await ConsentLog.create({ userId: user.id, type: 'marketing', version, granted: !!marketingConsent, ip, userAgent: ua })
      } catch (e) { console.error('[google register consent log]', e?.message) }
    }

    res.json({ user, token })
  } catch (error) {
    console.error('[GoogleOAuth]', error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

/**
 * POST /api/auth/apple
 *  Регистрация/вход через Apple. Body: { id_token, user?, marketingConsent?, consentVersion? }
 *  Верифицируем id_token по Apple JWKS (aud = APPLE_CLIENT_ID, iss = appleid.apple.com).
 */
router.post('/apple', async (req, res) => {
  try {
    if (!appleJwks) return res.status(503).json({ message: 'Apple Sign In не настроен на сервере' })
    const { id_token, credential, user: appleUser, marketingConsent, consentVersion } = req.body
    const idToken = id_token || credential
    if (!idToken) return res.status(400).json({ message: 'Нет id_token' })

    let payload
    try {
      const verified = await jwtVerify(idToken, appleJwks, {
        issuer: 'https://appleid.apple.com',
        audience: appleAudiences,
      })
      payload = verified.payload
    } catch (e) {
      console.error('[AppleSignIn] verify failed:', e.message)
      return res.status(401).json({ message: 'Неверный Apple токен' })
    }

    const appleId = payload.sub
    if (!appleId) return res.status(400).json({ message: 'Apple не вернул идентификатор' })
    let email = normalizeEmail(payload.email || '')

    // Имя Apple отдаёт ТОЛЬКО при первой авторизации, в поле user (объект/JSON-строка).
    let name = ''
    if (appleUser) {
      try {
        const u = typeof appleUser === 'string' ? JSON.parse(appleUser) : appleUser
        name = [u?.name?.firstName, u?.name?.lastName].filter(Boolean).join(' ').trim()
      } catch { /* ignore */ }
    }

    // 1. по appleId, 2. по email (привязка), 3. создаём
    let user = await User.findOne({ where: { appleId } })
    if (!user && email) {
      user = await User.findOne({ where: { email } })
      if (user) {
        user.appleId = appleId
        if (user.provider === 'local') user.provider = 'apple'
        if (!user.emailVerified) user.emailVerified = true
        await user.save()
      }
    }

    let isNewUser = false
    if (!user) {
      isNewUser = true
      user = await User.create({
        name: name || (email ? email.split('@')[0] : 'Apple User'),
        email: email || `${appleId}@privaterelay.appleid.com`,
        password: null,
        appleId,
        provider: 'apple',
        avatar: '',
        emailVerified: true,
        role: 'user',
        marketingConsent: !!marketingConsent,
      })
    }

    const token = generateToken(user.id, user.role, user.tokenVersion)
    await ActivityLog.create({
      userId: user.id, userName: user.name,
      action: 'login_apple', target: 'user',
    }).catch(() => {})

    // Фиксация согласий при регистрации через Apple (подтверждено в окне на клиенте) — Согласие §6.1
    if (isNewUser) {
      try {
        const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || ''
        const ua = String(req.headers['user-agent'] || '').slice(0, 500)
        const version = String(consentVersion || '').slice(0, 32)
        await ConsentLog.create({ userId: user.id, type: 'account', version, granted: true,
          categories: JSON.stringify({ terms: true, privacy: true, dataProcessing: true, crossBorder: true, via: 'apple' }), ip, userAgent: ua })
        await ConsentLog.create({ userId: user.id, type: 'marketing', version, granted: !!marketingConsent, ip, userAgent: ua })
      } catch (e) { console.error('[apple register consent log]', e?.message) }
    }

    res.json({ user, token })
  } catch (error) {
    console.error('[AppleSignIn]', error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

/**
 * POST /api/auth/google/link
 *  Привязать Google к УЖЕ авторизованному аккаунту.
 *  Авторизация: Bearer JWT (auth middleware).
 *  Body: { credential }
 */
router.post('/google/link', auth, async (req, res) => {
  try {
    if (!googleClient) return res.status(503).json({ message: 'Google OAuth не настроен' })
    const { credential } = req.body
    if (!credential) return res.status(400).json({ message: 'Нет credential' })

    let payload
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID })
      payload = ticket.getPayload()
    } catch (e) {
      return res.status(401).json({ message: 'Неверный Google токен' })
    }
    const googleId = payload.sub
    if (!googleId) return res.status(400).json({ message: 'Google не вернул sub' })

    const existing = await User.findOne({ where: { googleId } })
    if (existing && existing.id !== req.user.id) {
      return res.status(409).json({ message: 'Этот Google аккаунт уже привязан к другому пользователю' })
    }

    const user = await User.findByPk(req.user.id)
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' })

    user.googleId = googleId
    if (!user.avatar && payload.picture) user.avatar = payload.picture
    if (!user.emailVerified) user.emailVerified = true
    await user.save()
    invalidateUserCache(user.id)

    res.json({ user, linked: { google: { email: payload.email, picture: payload.picture } } })
  } catch (e) {
    console.error('[GoogleOAuth link]', e)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

/**
 * POST /api/auth/google/unlink
 *  Отвязать Google. Требует чтобы у пользователя был установлен пароль —
 *  иначе он не сможет залогиниться обычным способом.
 */
router.post('/google/unlink', auth, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id)
    if (!user) return res.status(404).json({ message: 'Пользователь не найден' })
    if (!user.googleId) return res.status(400).json({ message: 'Google не привязан' })
    if (!user.password) {
      return res.status(409).json({
        message: 'Сначала установите пароль — иначе вы не сможете войти без Google',
        needPasswordFirst: true,
      })
    }
    user.googleId = null
    user.provider = 'local'
    await user.save()
    invalidateUserCache(user.id)
    res.json({ user })
  } catch (e) {
    console.error('[GoogleOAuth unlink]', e)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

const generateToken = (id, role, tokenVersion) => jwt.sign({ id, role, tokenVersion }, JWT_SECRET, { expiresIn: JWT_EXPIRE })
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const generateCode = () => String(crypto.randomInt(100000, 1000000))

function isValidAttachmentUrl(url) {
  if (!url) return true // avatar is optional
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com'
  } catch {
    return false
  }
}

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, marketingConsent, consentVersion } = req.body
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Заполните все поля' })
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'Некорректный формат email' })
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Пароль должен содержать не менее 8 символов' })
    }

    const exists = await User.findOne({ where: { email: normalizeEmail(email) } })
    if (exists) {
      if (exists.emailVerified === false) {
        // Resend verification code without overwriting account data
        const code = generateCode()
        exists.verificationCode = code
        exists.verificationCodeExpires = new Date(Date.now() + 10 * 60 * 1000)
        exists.verificationAttempts = 0
        await exists.save()
        await sendVerificationCode(email, code)
      }
      // Return generic message regardless of whether account exists or is unverified
      return res.status(200).json({ message: 'Код подтверждения отправлен на email', email })
    }

    const code = generateCode()
    const marketing = !!marketingConsent
    const newUser = await User.create({
      name, email: normalizeEmail(email), password,
      emailVerified: false,
      marketingConsent: marketing,
      verificationCode: code,
      verificationCodeExpires: new Date(Date.now() + 10 * 60 * 1000),
    })
    await sendVerificationCode(email, code)

    // Фиксация согласий (дата/время, версия текста, ID, IP) — Согласие §6.1
    try {
      const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || ''
      const ua = String(req.headers['user-agent'] || '').slice(0, 500)
      const version = String(consentVersion || '').slice(0, 32)
      await ConsentLog.create({ userId: newUser.id, type: 'account', version, granted: true,
        categories: JSON.stringify({ terms: true, privacy: true, dataProcessing: true, crossBorder: true }), ip, userAgent: ua })
      await ConsentLog.create({ userId: newUser.id, type: 'marketing', version, granted: marketing, ip, userAgent: ua })
    } catch (e) { console.error('[register consent log]', e?.message) }

    res.status(201).json({ message: 'Код подтверждения отправлен на email', email })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Verify email
router.post('/verify-email', async (req, res) => {
  try {
    const { email, code } = req.body
    if (!email || !code) {
      return res.status(400).json({ message: 'Укажите email и код' })
    }

    const user = await User.findOne({ where: { email: normalizeEmail(email) } })
    if (!user || user.emailVerified !== false) {
      return res.status(400).json({ message: 'Некорректный запрос' })
    }

    if (user.verificationAttempts >= 3) {
      return res.status(429).json({ message: 'Превышено количество попыток. Запросите новый код' })
    }

    if (!user.verificationCode || user.verificationCodeExpires < new Date()) {
      return res.status(400).json({ message: 'Код истёк. Запросите новый код' })
    }

    if (user.verificationCode !== code.trim()) {
      user.verificationAttempts += 1
      await user.save()
      const remaining = 3 - user.verificationAttempts
      return res.status(400).json({ message: `Неверный код. Осталось попыток: ${remaining}` })
    }

    user.emailVerified = true
    user.verificationCode = null
    user.verificationCodeExpires = null
    user.verificationAttempts = 0
    await user.save()

    // Trial is now activated via Payme (100 сум) — see POST /subscriptions/payme/trial

    await ActivityLog.create({ userId: user.id, userName: user.name, action: 'register', target: 'user' })

    res.json({ message: 'Email подтверждён. Теперь вы можете войти' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Resend verification code
router.post('/resend-code', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) return res.status(400).json({ message: 'Укажите email' })

    const user = await User.findOne({ where: { email: normalizeEmail(email) } })
    if (!user || user.emailVerified !== false) {
      return res.json({ message: 'Если аккаунт существует, код отправлен' })
    }

    const secondsSinceLastSend = (Date.now() - new Date(user.updatedAt).getTime()) / 1000
    if (secondsSinceLastSend < 60) {
      return res.status(429).json({ message: 'Подождите перед повторной отправкой' })
    }

    const code = generateCode()
    user.verificationCode = code
    user.verificationCodeExpires = new Date(Date.now() + 10 * 60 * 1000)
    user.verificationAttempts = 0  // иначе после 3 неверных вводов новый код тоже даёт 429 (вечный лок)
    await user.save()
    await sendVerificationCode(email, code)

    res.json({ message: 'Код подтверждения отправлен' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Forgot password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) return res.status(400).json({ message: 'Укажите email' })

    const user = await User.findOne({ where: { email: normalizeEmail(email) } })
    if (user && user.emailVerified !== false) {
      const code = generateCode()
      user.resetCode = code
      user.resetCodeExpires = new Date(Date.now() + 10 * 60 * 1000)
      user.resetAttempts = 0
      await user.save()
      await sendResetCode(email, code)
    }

    res.json({ message: 'Если аккаунт существует, код сброса отправлен на email' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body
    if (!email || !code || !newPassword) {
      return res.status(400).json({ message: 'Заполните все поля' })
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'Пароль должен содержать не менее 8 символов' })
    }

    const user = await User.findOne({ where: { email: normalizeEmail(email) } })
    // Единое сообщение для "нет юзера" и "нет/истёк код" — не раскрываем,
    // существует ли аккаунт (антиэнумерация).
    if (!user) return res.status(400).json({ message: 'Неверный код или срок его действия истёк' })

    if (user.resetAttempts >= 3) {
      return res.status(429).json({ message: 'Превышено количество попыток. Запросите новый код' })
    }
    if (!user.resetCode || user.resetCodeExpires < new Date()) {
      return res.status(400).json({ message: 'Неверный код или срок его действия истёк' })
    }
    if (user.resetCode !== code.trim()) {
      user.resetAttempts += 1
      await user.save()
      const remaining = 3 - user.resetAttempts
      return res.status(400).json({ message: `Неверный код. Осталось попыток: ${remaining}` })
    }

    user.password = newPassword
    user.resetCode = null
    user.resetCodeExpires = null
    user.resetAttempts = 0
    user.tokenVersion = (user.tokenVersion || 0) + 1
    await user.save()
    invalidateUserCache(user.id)

    await ActivityLog.create({ userId: user.id, userName: user.name, action: 'password_reset', target: 'user' })

    res.json({ message: 'Пароль успешно изменён' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) {
      return res.status(400).json({ message: 'Заполните все поля' })
    }
    const user = await User.findOne({ where: { email: normalizeEmail(email) } })
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Неверный email или пароль' })
    }

    if (user.emailVerified === false) {
      return res.status(403).json({
        message: 'Email не подтверждён. Проверьте почту',
        needsVerification: true,
        email: user.email,
      })
    }

    const token = generateToken(user.id, user.role, user.tokenVersion)
    await ActivityLog.create({ userId: user.id, userName: user.name, action: 'login', target: 'user' })

    res.json({ user, token })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Get current user
router.get('/me', auth, async (req, res) => {
  res.json(req.user)
})

// Refresh access token — valid JWT only, issues a new one with full TTL.
// Use case: frontend interceptor detects 401 → calls /refresh with the
// current still-valid token → gets a fresh 8h token → retries the request.
// If the current token is expired beyond TTL — refresh also fails, user
// must re-login. Caller is auth-middleware-verified, so req.user is set.
router.post('/refresh', async (req, res) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '')
    if (!token) return res.status(401).json({ message: 'Нет токена' })
    let decoded
    try {
      decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true })
    } catch {
      return res.status(401).json({ message: 'Недействительный токен' })
    }
    const user = await User.findByPk(decoded.id)
    if (!user) return res.status(401).json({ message: 'Пользователь не найден' })
    if (decoded.tokenVersion !== undefined && decoded.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ message: 'Токен отозван' })
    }
    const newToken = generateToken(user.id, user.role, user.tokenVersion || 0)
    res.json({ token: newToken })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Не удалось обновить токен' })
  }
})

// Update profile
router.put('/me', auth, async (req, res) => {
  try {
    const { name, email, avatar } = req.body

    if (email && !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'Некорректный формат email' })
    }

    if (avatar && !isValidAttachmentUrl(avatar)) {
      return res.status(400).json({ message: 'Недопустимый URL аватара' })
    }

    if (email && normalizeEmail(email) !== req.user.email) {
      const exists = await User.findOne({
        where: { email: normalizeEmail(email), id: { [Op.ne]: req.user.id } },
      })
      if (exists) return res.status(400).json({ message: 'Этот email уже используется другим пользователем' })
    }

    const update = {}
    if (name !== undefined) update.name = name
    if (email !== undefined) update.email = normalizeEmail(email)
    if (avatar !== undefined) update.avatar = avatar

    await req.user.update(update)
    invalidateUserCache(req.user.id)
    res.json(req.user)
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Change password — step 1
router.post('/change-password-code', auth, async (req, res) => {
  try {
    const { currentPassword } = req.body
    if (!currentPassword) {
      return res.status(400).json({ message: 'Введите текущий пароль' })
    }
    const user = await User.findByPk(req.user.id)
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ message: 'Неверный текущий пароль' })
    }
    const code = generateCode()
    user.resetCode = code
    user.resetCodeExpires = new Date(Date.now() + 10 * 60 * 1000)
    user.resetAttempts = 0
    await user.save()
    await sendPasswordChangeCode(user.email, code)
    res.json({ message: 'Код подтверждения отправлен на email' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

// Change password — step 2
router.put('/change-password', auth, async (req, res) => {
  try {
    const { code, newPassword } = req.body
    if (!code || !newPassword) {
      return res.status(400).json({ message: 'Заполните все поля' })
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'Новый пароль должен содержать не менее 8 символов' })
    }
    const user = await User.findByPk(req.user.id)

    if (user.resetAttempts >= 3) {
      return res.status(429).json({ message: 'Превышено количество попыток. Запросите новый код' })
    }
    if (!user.resetCode || user.resetCodeExpires < new Date()) {
      return res.status(400).json({ message: 'Код истёк. Запросите новый' })
    }
    if (user.resetCode !== code.trim()) {
      user.resetAttempts += 1
      await user.save()
      const remaining = 3 - user.resetAttempts
      return res.status(400).json({ message: `Неверный код. Осталось попыток: ${remaining}` })
    }

    user.password = newPassword
    user.resetCode = null
    user.resetCodeExpires = null
    user.resetAttempts = 0
    user.tokenVersion = (user.tokenVersion || 0) + 1
    await user.save()
    invalidateUserCache(user.id)

    const token = generateToken(user.id, user.role, user.tokenVersion)
    await ActivityLog.create({ userId: user.id, userName: user.name, action: 'password_reset', target: 'user' })
    res.json({ message: 'Пароль изменён', token })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Внутренняя ошибка сервера' })
  }
})

export default router
