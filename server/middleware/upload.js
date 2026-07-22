import multer from 'multer'
import path from 'path'

const storage = multer.memoryStorage()

const imageFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|gif|webp|pdf/
  const ext = allowed.test(path.extname(file.originalname).toLowerCase())
  const mime = allowed.test(file.mimetype)
  if (ext && mime) return cb(null, true)
  cb(new Error('Разрешены только изображения (jpeg, jpg, png, gif, webp) и PDF'))
}

const ticketFilter = (req, file, cb) => {
  const allowedExt = /jpeg|jpg|png|gif|webp|pdf|doc|docx|xls|xlsx|zip|rar|txt|csv/
  const allowedMime = new Set([
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip', 'application/x-rar-compressed', 'application/vnd.rar',
    'text/plain', 'text/csv',
  ])
  const ext = allowedExt.test(path.extname(file.originalname).toLowerCase())
  const mime = allowedMime.has(file.mimetype)
  if (ext && mime) return cb(null, true)
  cb(new Error('Разрешены: изображения, PDF, документы (doc, xlsx), архивы (zip, rar), txt, csv'))
}

export const upload = multer({ storage, fileFilter: imageFilter, limits: { fileSize: 10 * 1024 * 1024 } })
export const ticketUpload = multer({ storage, fileFilter: ticketFilter, limits: { fileSize: 10 * 1024 * 1024 } })
// Larger PDF uploads for plagiarism-check and article submissions (enforced per-route by tier)
const pdfFilter = (_req, file, cb) => {
  if (/\.pdf$/i.test(file.originalname) || file.mimetype === 'application/pdf') return cb(null, true)
  cb(new Error('Только PDF'))
}
export const pdfUpload = multer({ storage, fileFilter: pdfFilter, limits: { fileSize: 50 * 1024 * 1024 } })

// Рукописи/документы (reference-check, etc.): PDF + Word + RTF/TXT/ODT.
// Фильтруем ТОЛЬКО по расширению — браузеры шлют ненадёжный mime (часто application/octet-stream),
// а реальный тип определяется по magic-байтам в обработчике. Это убирает ложные «ошибки сервера».
const docFilter = (_req, file, cb) => {
  if (/\.(pdf|docx?|rtf|txt|odt)$/i.test(file.originalname || '')) return cb(null, true)
  cb(new Error('Разрешены: PDF, Word (doc/docx), RTF, TXT, ODT'))
}
export const docUpload = multer({ storage, fileFilter: docFilter, limits: { fileSize: 50 * 1024 * 1024 } })
