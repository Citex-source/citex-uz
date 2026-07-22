import nodemailer from 'nodemailer'

/**
 * Normalize email for canonical storage and lookup.
 * - Trim + lowercase
 * - Gmail / googlemail.com: strip dots in local-part and trim "+suffix"
 *   (gmail treats a.b@gmail.com == ab@gmail.com == a.b+x@gmail.com)
 * Other providers are normalized only by trim+lowercase (RFC 5321 says
 * local-part is case-sensitive, but in practice nobody enforces it and
 * it's safer for UX to fold case).
 */
export function normalizeEmail(email) {
  if (!email || typeof email !== 'string') return ''
  let e = email.trim().toLowerCase()
  const at = e.indexOf('@')
  if (at <= 0) return e
  let local = e.slice(0, at)
  const domain = e.slice(at + 1)
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.split('+')[0]
    local = local.replace(/\./g, '')
  }
  return `${local}@${domain}`
}

const smtpHost = process.env.SMTP_HOST || 'localhost'
const smtpPort = Number(process.env.SMTP_PORT) || 25
const isLocal = smtpHost === 'localhost' || smtpHost === '127.0.0.1'

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  ...(isLocal ? { tls: { rejectUnauthorized: false } } : {
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  }),
})

// Bulk newsletter to subscribers. Sends ONE message per recipient (privacy — no shared To/CC),
// batched + throttled so the SMTP relay isn't hammered and deliverability isn't hurt. Returns counts.
export const sendNewsletter = async (recipients, subject, bodyHtml, { batchSize = 20, delayMs = 1000 } = {}) => {
  const list = [...new Set((recipients || []).map(e => String(e || '').trim()).filter(Boolean))]
  const from = process.env.SMTP_FROM || process.env.SMTP_USER
  const html = `<div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px;">
      <h2 style="color:#0D9488; margin-bottom:16px;">CiteX</h2>
      <div style="color:#374151; font-size:15px; line-height:1.6;">${bodyHtml}</div>
      <hr style="border:none; border-top:1px solid #e5e7eb; margin:24px 0;" />
      <p style="color:#9ca3af; font-size:12px;">Вы получили это письмо как подписчик CiteX (citex.uz).</p>
    </div>`
  let sent = 0, failed = 0
  for (let i = 0; i < list.length; i += batchSize) {
    const batch = list.slice(i, i + batchSize)
    await Promise.all(batch.map(async (to) => {
      try { await transporter.sendMail({ from, to, subject, html }); sent++ }
      catch { failed++ }
    }))
    if (i + batchSize < list.length) await new Promise(r => setTimeout(r, delayMs))
  }
  return { sent, failed, total: list.length }
}

export const sendVerificationCode = async (email, code) => {
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Код подтверждения — CiteX',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
        <h2 style="color: #0D9488; margin-bottom: 16px;">CiteX</h2>
        <p style="color: #374151; font-size: 15px;">Ваш код подтверждения:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0D9488; padding: 16px 0;">
          ${code}
        </div>
        <p style="color: #6b7280; font-size: 13px;">Код действителен 10 минут.</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
        <p style="color: #9ca3af; font-size: 12px;">Если вы не запрашивали этот код на CiteX, проигнорируйте это письмо.</p>
      </div>
    `,
  })
}

export const sendPasswordChangeCode = async (email, code) => {
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Смена пароля — CiteX',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
        <h2 style="color: #0D9488; margin-bottom: 16px;">CiteX</h2>
        <p style="color: #374151; font-size: 15px;">Вы запросили смену пароля. Ваш код подтверждения:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0D9488; padding: 16px 0;">
          ${code}
        </div>
        <p style="color: #6b7280; font-size: 13px;">Код действителен 10 минут.</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
        <p style="color: #9ca3af; font-size: 12px;">Если вы не запрашивали смену пароля, проигнорируйте это письмо.</p>
      </div>
    `,
  })
}

export const sendResetCode = async (email, code) => {
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Сброс пароля — CiteX',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
        <h2 style="color: #0D9488; margin-bottom: 16px;">CiteX</h2>
        <p style="color: #374151; font-size: 15px;">Вы запросили сброс пароля. Ваш код:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0D9488; padding: 16px 0;">
          ${code}
        </div>
        <p style="color: #6b7280; font-size: 13px;">Код действителен 10 минут.</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
        <p style="color: #9ca3af; font-size: 12px;">Если вы не запрашивали сброс пароля, проигнорируйте это письмо.</p>
      </div>
    `,
  })
}
