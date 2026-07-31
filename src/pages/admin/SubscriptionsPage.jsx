import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { CreditCard, CheckCircle, XCircle, RefreshCw } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'
import { AdminSidebar } from './AdminSidebar'

const STATUS_COLORS = {
  active:    'bg-green-100 text-green-700',
  expired:   'bg-red-100 text-red-700',
  cancelled: 'bg-surface-alt text-muted-foreground',
}
const STATUS_LABELS = {
  active:    'Активна',
  expired:   'Истекла',
  cancelled: 'Отменена',
}
const PLAN_LABELS = { basic: 'Базовый', standard: 'Стандарт', premium: 'Премиум', pro: 'Pro', free: 'Free' }

export default function SubscriptionsPage() {
  const [subs, setSubs] = useState([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(null)
  const [grant, setGrant] = useState({ email: '', plan: 'premium', months: 3 })
  const [granting, setGranting] = useState(false)

  const grantSub = async (e) => {
    e.preventDefault()
    if (!grant.email.trim()) { toast.error('Укажите email пользователя'); return }
    setGranting(true)
    try {
      await api.post('/subscriptions', { email: grant.email.trim(), plan: grant.plan, months: Number(grant.months) })
      toast.success(`Выдано: ${PLAN_LABELS[grant.plan] || grant.plan} — ${grant.email} (${grant.months} мес)`)
      setGrant({ email: '', plan: 'premium', months: 3 })
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Не удалось выдать подписку')
    } finally { setGranting(false) }
  }

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/subscriptions')
      const data = res.data
      setSubs(Array.isArray(data) ? data : data.subscriptions || [])
    } catch { toast.error('Не удалось загрузить подписки') }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const updateStatus = async (id, status) => {
    setUpdating(id)
    try {
      const res = await api.put(`/subscriptions/${id}/status`, { status })
      setSubs((prev) => prev.map((s) => s.id === id ? res.data : s))
      toast.success(status === 'active' ? 'Подписка активирована' : 'Подписка отменена')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка')
    } finally { setUpdating(null) }
  }

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <CreditCard size={24} className="text-primary" /> Подписки
        </h1>
        <button onClick={load} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-muted-foreground border border-border rounded-lg hover:bg-surface-alt cursor-pointer">
          <RefreshCw size={14} /> Обновить
        </button>
      </div>

      {/* Выдать подписку вручную (email + тариф + срок) */}
      <form onSubmit={grantSub} className="bg-card rounded-xl border border-border shadow-sm p-4 mb-6 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-xs text-muted-foreground mb-1">Email пользователя</label>
          <input type="email" value={grant.email} onChange={e => setGrant(g => ({ ...g, email: e.target.value }))}
            placeholder="user@example.com" autoComplete="off"
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" />
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Тариф</label>
          <select value={grant.plan} onChange={e => setGrant(g => ({ ...g, plan: e.target.value }))}
            className="px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground cursor-pointer">
            {['premium', 'pro', 'standard', 'basic', 'free'].map(p => <option key={p} value={p}>{PLAN_LABELS[p] || p}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Срок (мес)</label>
          <select value={grant.months} onChange={e => setGrant(g => ({ ...g, months: e.target.value }))}
            className="px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground cursor-pointer">
            {[1, 2, 3, 6, 12, 24].map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <button type="submit" disabled={granting}
          className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer">
          {granting ? 'Выдаю…' : 'Выдать подписку'}
        </button>
      </form>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : subs.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <CreditCard size={40} className="mx-auto mb-3 opacity-30" />
          <p>Нет подписок</p>
        </div>
      ) : (
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-surface-alt text-xs text-muted-foreground uppercase">
                <th className="px-4 py-3 text-left">Пользователь</th>
                <th className="px-4 py-3 text-left">Тариф</th>
                <th className="px-4 py-3 text-left">Статус</th>
                <th className="px-4 py-3 text-left">Оплата</th>
                <th className="px-4 py-3 text-left">Дата окончания</th>
                <th className="px-4 py-3 text-left">Действия</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-t border-border hover:bg-primary/5">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-foreground">{s.user?.name || '—'}</p>
                    <p className="text-xs text-muted-foreground">{s.user?.email || '—'}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm font-medium text-foreground">{PLAN_LABELS[s.plan] || s.plan}</span>
                    <p className="text-xs text-muted-foreground">{s.price?.toLocaleString('ru-RU')} сум/мес</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[s.status] || 'bg-surface-alt text-muted-foreground'}`}>
                      {STATUS_LABELS[s.status] || s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{s.paymentMethod || '—'}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {s.endDate ? new Date(s.endDate).toLocaleDateString('ru-RU') : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {s.status !== 'active' ? (
                        <button
                          onClick={() => updateStatus(s.id, 'active')}
                          disabled={updating === s.id}
                          title="Активировать"
                          className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle size={16} />
                        </button>
                      ) : (
                        <button
                          onClick={() => updateStatus(s.id, 'cancelled')}
                          disabled={updating === s.id}
                          title="Отменить"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <XCircle size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
      </main>
    </div>
  )
}
