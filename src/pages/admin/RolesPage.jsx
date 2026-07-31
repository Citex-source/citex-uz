import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Shield, Check, Users, ArrowRight } from 'lucide-react'
import { AdminSidebar } from './AdminSidebar'

const roles = [
  { id: 'user', name: 'Пользователь', description: 'Базовый доступ к чтению статей', permissions: { readArticles: true, downloadArticles: true, manageProfile: true, manageArticles: false, manageUsers: false, manageSettings: false, viewAnalytics: false, viewLogs: false } },
  { id: 'admin', name: 'Администратор', description: 'Управление контентом и пользователями', permissions: { readArticles: true, downloadArticles: true, manageProfile: true, manageArticles: true, manageUsers: true, manageSettings: false, viewAnalytics: true, viewLogs: true } },
  { id: 'superadmin', name: 'Суперадмин', description: 'Полный доступ ко всем функциям', permissions: { readArticles: true, downloadArticles: true, manageProfile: true, manageArticles: true, manageUsers: true, manageSettings: true, viewAnalytics: true, viewLogs: true } },
]

const permissionNames = {
  readArticles: 'Читать статьи', downloadArticles: 'Скачивать статьи', manageProfile: 'Управлять профилем',
  manageArticles: 'Управлять статьями', manageUsers: 'Управлять пользователями', manageSettings: 'Изменять настройки',
  viewAnalytics: 'Просматривать аналитику', viewLogs: 'Просматривать логи',
}

export default function RolesPage() {
  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <main className="flex-1 ml-60 p-8">
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-2"><Shield size={24} className="text-primary" /> Роли и права</h1>
      <Link to="/admin/users" className="flex items-center justify-between gap-3 p-4 mb-6 bg-primary/10 border border-primary/30 rounded-xl hover:bg-primary/20 transition-colors">
        <div className="flex items-center gap-3">
          <Users size={20} className="text-primary" />
          <div>
            <p className="text-sm font-medium text-foreground">Назначить роль конкретному пользователю</p>
            <p className="text-xs text-muted-foreground">Перейти к списку пользователей и поменять им роль</p>
          </div>
        </div>
        <ArrowRight size={18} className="text-primary" />
      </Link>
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-surface-alt text-xs text-muted-foreground uppercase">
              <th className="px-4 py-3 text-left">Право</th>
              {roles.map(r => <th key={r.id} className="px-4 py-3 text-center">{r.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {Object.entries(permissionNames).map(([key, label]) => (
              <tr key={key} className="border-t border-border">
                <td className="px-4 py-3 text-sm text-foreground">{label}</td>
                {roles.map(r => (
                  <td key={r.id} className="px-4 py-3 text-center">
                    {r.permissions[key] ? <Check size={16} className="text-green-500 mx-auto" /> : <span className="text-muted-foreground">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid md:grid-cols-3 gap-4 mt-6">
        {roles.map(r => (
          <div key={r.id} className="bg-card rounded-xl border border-border p-5 shadow-sm">
            <h3 className="font-semibold text-foreground">{r.name}</h3>
            <p className="text-xs text-muted-foreground mt-1">{r.description}</p>
            <p className="text-xs text-primary mt-2">{Object.values(r.permissions).filter(Boolean).length} / {Object.keys(r.permissions).length} прав</p>
          </div>
        ))}
      </div>
    </motion.div>
      </main>
    </div>
  )
}
