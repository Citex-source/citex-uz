import { api } from '../lib/api'

// ВАЖНО: axios-инстанс по умолчанию шлёт Content-Type: application/json.
// Для FormData его надо СНЯТЬ (undefined) — тогда браузер сам проставит
// multipart/form-data; boundary=… Иначе multer на бэке не распарсит файл
// (req.file === undefined) и загрузка аватара/файла молча ломается.
const MULTIPART = { headers: { 'Content-Type': undefined } }

export const uploadFile = async (file) => {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post('/upload', form, MULTIPART)
  return res.data.url
}

export const uploadAvatar = async (file) => {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post('/upload/avatar', form, MULTIPART)
  return res.data.url
}
