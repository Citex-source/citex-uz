import { useState, useRef } from 'react'
import { Upload, X, Image } from 'lucide-react'
import { uploadFile } from '../../api/upload'

export default function ImageUpload({ value, onChange, label = 'Фото', className = '' }) {
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef()

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return alert('Только изображения')
    if (file.size > 5 * 1024 * 1024) return alert('Максимум 5 МБ')
    setUploading(true)
    try {
      const url = await uploadFile(file)
      onChange(url)
    } catch {
      alert('Ошибка загрузки')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={className}>
      <label className="text-sm font-medium text-foreground block mb-1">{label}</label>
      {value ? (
        <div className="relative inline-block">
          <img src={value} alt="preview" className="w-32 h-32 object-cover rounded-xl border border-border" />
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex flex-col items-center justify-center w-32 h-32 border-2 border-dashed border-border rounded-xl hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer disabled:opacity-50"
        >
          {uploading ? (
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <Image size={22} className="text-muted-foreground mb-1.5" />
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Upload size={11} /> Загрузить</span>
            </>
          )}
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  )
}
