import { useEffect, useRef, useState, useCallback } from 'react'
import { X, Check, ZoomIn, Loader2 } from 'lucide-react'
import { useI18n, pick } from '../i18n/index'

// Круглый редактор аватара без внешних зависимостей.
// Пользователь двигает/зумит фото; кружок показывает, что останется.
// На выходе — квадратный кроп (отображается круглым в UI) через canvas.toBlob.
const SIZE = 260 // размер области кропа (px), = диаметр кружка

export default function AvatarCropModal({ file, onCancel, onSave, busy = false }) {
  const { lang } = useI18n()
  const canvasRef = useRef(null)
  const [img, setImg] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const drag = useRef(null)

  // Загружаем изображение из File
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => { setImg(im); setZoom(1); setPos({ x: 0, y: 0 }) }
    im.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  const baseScale = img ? SIZE / Math.min(img.width, img.height) : 1

  const draw = useCallback(() => {
    const cv = canvasRef.current
    if (!cv || !img) return
    const ctx = cv.getContext('2d')
    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = '#0b1120'
    ctx.fillRect(0, 0, SIZE, SIZE)
    const s = baseScale * zoom
    ctx.save()
    ctx.translate(SIZE / 2 + pos.x, SIZE / 2 + pos.y)
    ctx.scale(s, s)
    ctx.drawImage(img, -img.width / 2, -img.height / 2)
    ctx.restore()
  }, [img, zoom, pos, baseScale])

  useEffect(() => { draw() }, [draw])

  // Перетаскивание (мышь + тач)
  const start = (cx, cy) => { drag.current = { cx, cy, ox: pos.x, oy: pos.y } }
  const move = (cx, cy) => {
    if (!drag.current) return
    setPos({ x: drag.current.ox + (cx - drag.current.cx), y: drag.current.oy + (cy - drag.current.cy) })
  }
  const end = () => { drag.current = null }

  const save = () => {
    const cv = canvasRef.current
    if (!cv) return
    // экспортный canvas 320px (чётче), тот же трансформ
    const out = document.createElement('canvas')
    out.width = 320; out.height = 320
    const k = 320 / SIZE
    const ctx = out.getContext('2d')
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 320, 320)
    const s = baseScale * zoom * k
    ctx.translate(160 + pos.x * k, 160 + pos.y * k)
    ctx.scale(s, s)
    ctx.drawImage(img, -img.width / 2, -img.height / 2)
    out.toBlob((blob) => { if (blob) onSave(blob) }, 'image/jpeg', 0.9)
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onMouseUp={end} onMouseLeave={end}>
      <div className="bg-card rounded-2xl border border-border shadow-xl w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground">{pick(lang, 'Редактор аватара', 'Avatarni tahrirlash', 'Avatar editor')}</h3>
          <button onClick={onCancel} disabled={busy} className="p-1 rounded hover:bg-muted text-muted-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="relative mx-auto select-none touch-none" style={{ width: SIZE, height: SIZE }}
          onMouseDown={(e) => start(e.clientX, e.clientY)}
          onMouseMove={(e) => move(e.clientX, e.clientY)}
          onTouchStart={(e) => start(e.touches[0].clientX, e.touches[0].clientY)}
          onTouchMove={(e) => move(e.touches[0].clientX, e.touches[0].clientY)}
          onTouchEnd={end}
        >
          <canvas ref={canvasRef} width={SIZE} height={SIZE} className="rounded-lg cursor-move block" />
          {/* Круглая маска: затемняем всё вне кружка + белое кольцо */}
          <div className="absolute inset-0 rounded-full pointer-events-none"
            style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)', outline: '2px solid rgba(255,255,255,0.9)' }} />
        </div>

        <div className="flex items-center gap-2 mt-4">
          <ZoomIn className="w-4 h-4 text-muted-foreground shrink-0" />
          <input type="range" min="1" max="3" step="0.01" value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))} className="w-full accent-primary" />
        </div>
        <p className="text-xs text-muted-foreground text-center mt-1">
          {pick(lang, 'Двигайте и увеличивайте фото — останется то, что в круге', 'Suratni suring va kattalashtiring — doiradagi qism qoladi', 'Drag and zoom the photo — what stays inside the circle is kept')}
        </p>

        <div className="flex gap-2 mt-4">
          <button onClick={onCancel} disabled={busy} className="flex-1 py-2.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:bg-muted disabled:opacity-50">
            {pick(lang, 'Отмена', 'Bekor qilish', 'Cancel')}
          </button>
          <button onClick={save} disabled={busy || !img} className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {pick(lang, 'Сохранить', 'Saqlash', 'Save')}
          </button>
        </div>
      </div>
    </div>
  )
}
