import { useEffect, useState } from 'react'
import { usersApi, api } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import { MoreVertical } from 'lucide-react'
import toast from 'react-hot-toast'

const ROLES = ['user', 'admin', 'superadmin']
const ROLE_LABELS = { user: 'Пользователь', admin: 'Администратор', superadmin: 'Суперадмин' }
const ROLE_COLORS = { user: 'bg-muted text-muted-foreground', admin: 'bg-primary/15 text-primary', superadmin: 'bg-amber-500/15 text-amber-600' }
const PLANS = ['premium', 'pro', 'standard', 'basic', 'free']

// Per-user action menu: grant subscription + ban/unban, right from the row.
function UserActions({ user, onGrant, onBan }) {
  const [open, setOpen] = useState(false)
  const [plan, setPlan] = useState('premium')
  const [months, setMonths] = useState(3)
  const [busy, setBusy] = useState(false)
  return (
    <div className="relative flex justify-end">
      <button onClick={() => setOpen(o => !o)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Действия">
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-8 w-60 bg-card border border-border rounded-xl shadow-lg z-20 p-3 space-y-2 text-left">
            <p className="text-xs font-semibold text-foreground">Выдать подписку</p>
            <div className="flex gap-2">
              <select value={plan} onChange={e => setPlan(e.target.value)} className="flex-1 text-xs px-2 py-1.5 rounded-lg border border-border bg-background text-foreground cursor-pointer">
                {PLANS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <select value={months} onChange={e => setMonths(Number(e.target.value))} className="w-16 text-xs px-2 py-1.5 rounded-lg border border-border bg-background text-foreground cursor-pointer">
                {[1, 3, 6, 12, 24].map(m => <option key={m} value={m}>{m}м</option>)}
              </select>
            </div>
            <button disabled={busy} onClick={async () => { setBusy(true); await onGrant(user.id, plan, months); setBusy(false); setOpen(false) }}
              className="w-full text-xs py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50">
              Выдать
            </button>
            <div className="border-t border-border pt-2">
              {user.banned ? (
                <button onClick={async () => { await onBan(user.id, false); setOpen(false) }} className="w-full text-xs py-1.5 rounded-lg text-green-600 hover:bg-green-500/10 font-medium transition-colors">
                  Разбанить
                </button>
              ) : (
                <button onClick={async () => { if (window.confirm(`Забанить ${user.email}?`)) { await onBan(user.id, true); setOpen(false) } }}
                  className="w-full text-xs py-1.5 rounded-lg text-red-600 hover:bg-red-500/10 font-medium transition-colors">
                  Забанить
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function AdminUsersPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadAll() {
      try {
        const first = await usersApi.list({ page: 1, limit: 100 })
        const d = first.data
        let all = Array.isArray(d) ? d : (d.users ?? d.data ?? [])
        const pages = (d && d.pages) || 1
        if (pages > 1) {
          const rest = await Promise.all(
            Array.from({ length: pages - 1 }, (_, i) => usersApi.list({ page: i + 2, limit: 100 }))
          )
          rest.forEach(r => { all = all.concat(r.data?.users ?? []) })
        }
        setItems(all)
      } catch (err) {
        console.error('UsersListPage load error:', err)
        toast.error('Ошибка загрузки')
      } finally {
        setLoading(false)
      }
    }
    loadAll()
  }, [])

  async function handleRoleChange(id, role) {
    try {
      await usersApi.updateRole(id, role)
      setItems(prev => prev.map(u => u.id === id ? { ...u, role } : u))
      toast.success('Роль обновлена')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка')
    }
  }

  async function handleGrant(id, plan, months) {
    try {
      await api.post('/subscriptions', { userId: id, plan, months })
      setItems(prev => prev.map(u => u.id === id ? { ...u, subscriptionPlan: plan, subscription: { ...(u.subscription || {}), plan } } : u))
      toast.success(`Подписка «${plan}» выдана на ${months} мес`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Не удалось выдать подписку')
    }
  }

  async function handleBan(id, banned) {
    try {
      await api.put(`/users/${id}/ban`, { banned })
      setItems(prev => prev.map(u => u.id === id ? { ...u, banned } : u))
      toast.success(banned ? 'Пользователь забанен' : 'Пользователь разбанен')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка')
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Пользователь',
      render: r => (
        <div>
          <p className="font-medium text-foreground flex items-center gap-2">
            {r.name}
            {r.banned && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-500/15 text-red-600">Забанен</span>}
          </p>
          <p className="text-xs text-muted-foreground">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Роль',
      render: r => (
        <select
          value={r.role}
          onChange={(e) => handleRoleChange(r.id, e.target.value)}
          className={`text-xs font-medium px-2.5 py-1 rounded-full border-0 cursor-pointer focus:outline-none ${ROLE_COLORS[r.role]}`}
        >
          {ROLES.map(role => (
            <option key={role} value={role}>{ROLE_LABELS[role]}</option>
          ))}
        </select>
      ),
    },
    {
      key: 'subscriptionPlan',
      label: 'Подписка',
      render: r => <span className="text-muted-foreground capitalize">{r.subscription?.plan || r.subscriptionPlan || 'free'}</span>,
    },
    {
      key: 'actions',
      label: '',
      render: r => <UserActions user={r} onGrant={handleGrant} onBan={handleBan} />,
    },
  ]

  return (
    <AdminTable
      title="Пользователи"
      items={items}
      columns={columns}
      loading={loading}
    />
  )
}
