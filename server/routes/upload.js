import { Router } from 'express'
import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import { auth, admin } from '../middleware/auth.js'
import { upload, ticketUpload } from '../middleware/upload.js'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const router = Router()

router.post('/', auth, admin, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Файл слишком большой. Максимум 10 МБ' })
      }
      return res.status(400).json({ message: err.message })
    }
    if (err) {
      return res.status(400).json({ message: err.message })
    }
    if (!req.file) return res.status(400).json({ message: 'Файл не загружен' })

    const stream = cloudinary.uploader.upload_stream(
      { folder: 'inlibrary', resource_type: 'auto' },
      (error, result) => {
        if (error) {
          console.error('Cloudinary upload error:', error)
          return res.status(500).json({ message: 'Ошибка загрузки в облако' })
        }
        res.json({ url: result.secure_url, filename: result.public_id })
      }
    )
    stream.end(req.file.buffer)
  })
})

// Avatar upload — any authenticated user
router.post('/avatar', auth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Файл слишком большой. Максимум 10 МБ' })
      }
      return res.status(400).json({ message: err.message })
    }
    if (err) {
      return res.status(400).json({ message: err.message })
    }
    if (!req.file) return res.status(400).json({ message: 'Файл не загружен' })

    const stream = cloudinary.uploader.upload_stream(
      { folder: 'inlibrary/avatars', resource_type: 'image', transformation: [{ width: 256, height: 256, crop: 'fill' }] },
      (error, result) => {
        if (error) {
          console.error('Cloudinary upload error:', error)
          return res.status(500).json({ message: 'Ошибка загрузки в облако' })
        }
        res.json({ url: result.secure_url })
      }
    )
    stream.end(req.file.buffer)
  })
})

// Ticket attachment upload — any authenticated user
router.post('/ticket', auth, (req, res, next) => {
  ticketUpload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Файл слишком большой. Максимум 10 МБ' })
      }
      return res.status(400).json({ message: err.message })
    }
    if (err) {
      return res.status(400).json({ message: err.message })
    }
    if (!req.file) return res.status(400).json({ message: 'Файл не загружен' })

    const stream = cloudinary.uploader.upload_stream(
      { folder: 'inlibrary/tickets', resource_type: 'auto' },
      (error, result) => {
        if (error) {
          console.error('Cloudinary upload error:', error)
          return res.status(500).json({ message: 'Ошибка загрузки в облако' })
        }
        res.json({ url: result.secure_url, filename: req.file.originalname })
      }
    )
    stream.end(req.file.buffer)
  })
})

export default router
