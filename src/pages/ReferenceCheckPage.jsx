import { useState } from 'react'
import { Upload, FileText, AlertTriangle, CheckCircle, XCircle, Loader2, ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import toast from 'react-hot-toast'
import { useI18n, pick } from '../i18n/index'

export default function ReferenceCheckPage() {
  const { lang } = useI18n()
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  const handleUpload = async () => {
    if (!file) return
    setLoading(true)
    setResult(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await api.post('/rag/reference-check', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
      })
      setResult(res.data)
    } catch (err) {
      toast.error(err.response?.data?.message || pick(lang, 'Ошибка проверки', 'Tekshirish xatosi', 'Verification error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link to="/" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary text-sm mb-6">
          <ArrowLeft className="w-4 h-4" /> {pick(lang, 'Назад', 'Orqaga', 'Back')}
        </Link>

        <h1 className="text-2xl font-bold text-foreground mb-2">{pick(lang, 'Проверка ссылок рукописи', "Qo'lyozma havolalarini tekshirish", 'Manuscript reference check')}</h1>
        <p className="text-muted-foreground text-sm mb-8">
          {pick(lang,
            'Загрузите PDF или DOCX вашей статьи — система проверит список литературы на отозванные статьи, редакционные пометки и проблемные ссылки.',
            "Maqolangizning PDF yoki DOCX faylini yuklang — tizim adabiyotlar ro'yxatini qaytarilgan maqolalar, tahririy belgilar va muammoli havolalar uchun tekshiradi.",
            'Upload the PDF or DOCX of your article — the system will check the reference list for retracted articles, editorial notes, and problematic references.')}
        </p>

        {/* Upload area */}
        <div className="bg-card border-2 border-dashed border-border rounded-2xl p-8 text-center mb-8 hover:border-primary/40 transition-colors">
          <input
            type="file"
            accept=".pdf,.docx"
            onChange={(e) => { setFile(e.target.files[0] || null); setResult(null) }}
            className="hidden"
            id="ref-file"
          />
          <label htmlFor="ref-file" className="cursor-pointer">
            <Upload className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            {file ? (
              <p className="text-foreground font-medium">{file.name} <span className="text-muted-foreground text-sm">({(file.size / 1024 / 1024).toFixed(1)} MB)</span></p>
            ) : (
              <p className="text-muted-foreground">{pick(lang, 'Нажмите для выбора PDF или DOCX файла', 'PDF yoki DOCX faylni tanlang', 'Click to select a PDF or DOCX file')}</p>
            )}
          </label>
        </div>

        <button
          onClick={handleUpload}
          disabled={!file || loading}
          className="w-full py-3 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> {pick(lang, 'Анализ рукописи...', "Qo'lyozma tahlili...", 'Analyzing manuscript...')}</>
          ) : (
            <><FileText className="w-5 h-5" /> {pick(lang, 'Проверить ссылки', 'Havolalarni tekshirish', 'Check references')}</>
          )}
        </button>

        {/* Results */}
        {result && (
          <div className="mt-10 space-y-6">
            {/* Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-foreground">{result.total || 0}</p>
                <p className="text-xs text-muted-foreground">{pick(lang, 'Ссылок найдено', 'Havolalar topildi', 'References found')}</p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-green-600">{result.found || 0}</p>
                <p className="text-xs text-muted-foreground">{pick(lang, 'Проверено', 'Tekshirildi', 'Verified')}</p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-red-500">{result.retracted || 0}</p>
                <p className="text-xs text-muted-foreground">{pick(lang, 'Отозвано', 'Qaytarilgan', 'Retracted')}</p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-amber-500">{result.warnings || 0}</p>
                <p className="text-xs text-muted-foreground">{pick(lang, 'Предупреждений', 'Ogohlantirishlar', 'Warnings')}</p>
              </div>
            </div>

            {/* Summary text */}
            {result.summary && (
              <div className="bg-card border border-border rounded-xl p-5">
                <h3 className="text-sm font-semibold text-foreground mb-2">{pick(lang, 'Заключение', 'Xulosa', 'Conclusion')}</h3>
                <p className="text-sm text-muted-foreground whitespace-pre-line">{result.summary}</p>
              </div>
            )}

            {/* References list */}
            {result.references && result.references.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">{pick(lang, 'Детали по ссылкам', 'Havolalar tafsilotlari', 'Reference details')}</h3>
                {result.references.map((ref, i) => {
                  const display = ref.matchedArticle || ref.original || {}
                  const statusClass = ref.status === 'retracted' ? 'border-red-300 bg-red-50/50' :
                    ref.status === 'warning' ? 'border-amber-300 bg-amber-50/50' :
                    ref.status === 'found' ? 'border-green-200 bg-green-50/30' : 'border-border'
                  return (
                  <div key={i} className={`bg-card border rounded-xl p-4 ${statusClass}`}>
                    <div className="flex items-start gap-3">
                      {ref.status === 'retracted' ? <XCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" /> :
                       ref.status === 'warning' ? <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" /> :
                       ref.status === 'found' ? <CheckCircle className="w-5 h-5 text-green-500 shrink-0 mt-0.5" /> :
                       <FileText className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">{display.title || `Ссылка ${i + 1}`}</p>
                        {display.authors && <p className="text-xs text-muted-foreground mt-0.5">{display.authors}</p>}
                        {(display.year || ref.original?.year) && <span className="text-xs text-muted-foreground"> ({display.year || ref.original?.year})</span>}
                        {(display.doi || ref.original?.doi) && <p className="text-xs text-primary mt-1">DOI: {display.doi || ref.original?.doi}</p>}
                        {display.source && <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded mt-1 inline-block">{display.source}</span>}
                        {ref.warnings?.length > 0 && ref.warnings.map((w, wi) => (
                          <p key={wi} className="text-xs text-amber-600 font-medium mt-1">{w}</p>
                        ))}
                      </div>
                    </div>
                  </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
