import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Activity, Zap, Coins, Timer, Users, Loader, MessageSquare } from 'lucide-react'
import { api } from '../../lib/api'
import { AdminSidebar } from './AdminSidebar'

const fmtNum = (n) => (n || 0).toLocaleString('ru-RU')
const fmtTokens = (n) => {
  n = n || 0
  if (n >= 1e9) return (n / 1e9).toFixed(2) + ' млрд'
  if (n >= 1e6) return (n / 1e6).toFixed(2) + ' млн'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + ' тыс'
  return String(n)
}
const fmtCost = (cents) => '$' + ((cents || 0) / 100).toFixed(2)
const fmtMs = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(1) + ' с' : Math.round(ms || 0) + ' мс')

function Kpi({ icon: Icon, label, value, sub }) {
  return (
    <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1"><Icon size={14} /> {label}</div>
      <p className="text-2xl font-bold text-foreground tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  )
}

export default function UsagePage() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)

  useEffect(() => {
    api.get('/usage/admin/overview')
      .then((res) => setData(res.data))
      .catch((e) => { console.error('UsagePage load error:', e); setErr(true) })
      .finally(() => setLoading(false))
  }, [])

  const shell = (children) => (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">{children}</main>
    </div>
  )

  if (loading) return shell(
    <div className="flex justify-center py-20"><Loader size={24} className="animate-spin text-muted-foreground" /></div>
  )
  if (err || !data) return shell(
    <p className="text-muted-foreground">Не удалось загрузить статистику нагрузки.</p>
  )

  const { today = {}, last7d = {}, daily = [], byEndpoint = [], topUsers = [] } = data
  const maxReq = Math.max(...daily.map(d => d.requests || 0), 1)
  const maxEp = Math.max(...byEndpoint.map(e => e.requests || 0), 1)
  const maxUserReq = Math.max(...topUsers.map(u => u.requests || 0), 1)

  return shell(
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-bold text-foreground mb-1 flex items-center gap-2">
        <Activity size={24} className="text-primary" /> Нагрузка ИИ
      </h1>
      <p className="text-sm text-muted-foreground mb-6">Кто сколько запросов и токенов расходует — сегодня и за 7 дней.</p>

      {/* Today */}
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Сегодня</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <Kpi icon={MessageSquare} label="Запросы" value={fmtNum(today.requests)} sub={`${fmtNum(today.users)} польз.`} />
        <Kpi icon={Zap} label="Токены" value={fmtTokens(today.tokens)} sub={`↓${fmtTokens(today.tokensIn)} · ↑${fmtTokens(today.tokensOut)}`} />
        <Kpi icon={Coins} label="Стоимость" value={fmtCost(today.costCents)} />
        <Kpi icon={Timer} label="Ср. ответ" value={fmtMs(today.avgMs)} />
        <Kpi icon={Users} label="Активных" value={fmtNum(today.users)} sub="уник. пользователей" />
      </div>

      {/* 7 days */}
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">За 7 дней</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <Kpi icon={MessageSquare} label="Запросы" value={fmtNum(last7d.requests)} />
        <Kpi icon={Zap} label="Токены" value={fmtTokens(last7d.tokens)} sub={`↓${fmtTokens(last7d.tokensIn)} · ↑${fmtTokens(last7d.tokensOut)}`} />
        <Kpi icon={Coins} label="Стоимость" value={fmtCost(last7d.costCents)} />
        <Kpi icon={Timer} label="Ср. ответ" value={fmtMs(last7d.avgMs)} />
        <Kpi icon={Users} label="Активных" value={fmtNum(last7d.users)} sub="уник. за неделю" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* Daily requests chart */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <h2 className="font-semibold text-foreground mb-4">Запросы по дням</h2>
          <div className="flex items-end gap-3 h-48">
            {daily.length > 0 ? daily.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground tabular-nums">{fmtNum(d.requests)}</span>
                <div
                  className="w-full bg-primary/80 rounded-t-md hover:bg-primary transition-colors"
                  style={{ height: `${(d.requests / maxReq) * 100}%`, minHeight: 4 }}
                  title={`${fmtNum(d.tokens)} токенов`}
                />
                <span className="text-[10px] text-muted-foreground">{String(d.date).slice(5)}</span>
              </div>
            )) : <p className="text-muted-foreground text-sm w-full text-center self-center">Нет данных</p>}
          </div>
        </div>

        {/* By endpoint */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
          <h2 className="font-semibold text-foreground mb-4">По разделам</h2>
          <div className="space-y-3">
            {byEndpoint.length > 0 ? byEndpoint.map((e) => (
              <div key={e.endpoint}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-foreground truncate">{e.endpoint}</span>
                  <span className="text-muted-foreground tabular-nums">{fmtNum(e.requests)}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary/70 rounded-full" style={{ width: `${(e.requests / maxEp) * 100}%` }} />
                </div>
              </div>
            )) : <p className="text-muted-foreground text-sm">Нет данных</p>}
          </div>
        </div>
      </div>

      {/* Top users — кто сколько */}
      <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
        <h2 className="font-semibold text-foreground mb-4">Топ пользователей по нагрузке (7 дней)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="pb-2 pr-3 font-medium">#</th>
                <th className="pb-2 pr-3 font-medium">Пользователь</th>
                <th className="pb-2 pr-3 font-medium text-right">Запросы</th>
                <th className="pb-2 pr-3 font-medium text-right">Токены</th>
                <th className="pb-2 font-medium text-right">Стоимость</th>
              </tr>
            </thead>
            <tbody>
              {topUsers.length > 0 ? topUsers.map((u, i) => (
                <tr key={u.userId} className="border-b border-border/50 last:border-0">
                  <td className="py-2 pr-3 text-muted-foreground tabular-nums">{i + 1}</td>
                  <td className="py-2 pr-3">
                    <p className="text-foreground font-medium truncate max-w-[220px]">{u.name}</p>
                    <p className="text-xs text-muted-foreground truncate max-w-[220px]">{u.email}</p>
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums font-medium text-foreground">{fmtNum(u.requests)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">{fmtTokens(u.tokens)}</td>
                  <td className="py-2 text-right tabular-nums text-muted-foreground">{fmtCost(u.costCents)}</td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">Нет данных за период</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  )
}
