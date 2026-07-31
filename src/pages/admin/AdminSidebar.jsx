import { Link } from 'react-router-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, FileText, BookOpen, Users, Building2, Tag,
  LogOut, ChevronRight, Settings, Rss, FileStack, CreditCard,
  ShieldCheck, Globe, BarChart2, ScrollText, UserCog, Mail, BookUser, User, Headset, Activity
} from 'lucide-react'

import { useAuth } from '../../context/AuthContext'
import { BRAND } from '../../config/brand'
import toast from 'react-hot-toast'

const cn = (...classes) => classes.filter(Boolean).join(' ')

const navItems = [
  { href: '/admin', label: 'Дашборд', icon: LayoutDashboard, exact: true },
  { href: '/admin/articles', label: 'Статьи', icon: FileText },
  { href: '/admin/journals', label: 'Журналы', icon: BookOpen },
  { href: '/admin/authors', label: 'Авторы', icon: BookUser },
  { href: '/admin/organizations', label: 'Организации', icon: Building2 },
  { href: '/admin/categories', label: 'Категории', icon: Tag },
  { href: '/admin/blog', label: 'Блог', icon: Rss },
  { href: '/admin/pages', label: 'Страницы', icon: FileStack },
  { href: '/admin/users', label: 'Пользователи', icon: Users },
  { href: '/admin/subscriptions', label: 'Подписки', icon: CreditCard },
  { href: '/admin/moderation', label: 'Модерация', icon: ShieldCheck },
  { href: '/admin/subscribers', label: 'Email рассылка', icon: Mail },
  { href: '/admin/tickets', label: 'Тех. поддержка', icon: Headset },
  { href: '/admin/roles', label: 'Роли', icon: UserCog },
  { href: '/admin/seo', label: 'SEO', icon: Globe },
  { href: '/admin/settings', label: 'Настройки', icon: Settings },
  { href: '/admin/analytics', label: 'Аналитика', icon: BarChart2 },
  { href: '/admin/usage', label: 'Нагрузка ИИ', icon: Activity },
  { href: '/admin/logs', label: 'Логи', icon: ScrollText },
]

export function AdminSidebar() {
  const pathname = useLocation().pathname
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/')
    toast.success('Вы вышли из системы')
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-40 w-60 flex flex-col bg-card border-r border-border">
      {/* Logo */}
      <div className="h-16 flex items-center px-5 border-b border-border">
        <Link to="/" className="flex items-center">
          <img src={BRAND.logo} alt={BRAND.name} className="h-8 w-auto" />
        </Link>
        <span className="ml-2 text-xs font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary">Admin</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-0.5">
        {navItems.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className={cn('w-4 h-4 shrink-0 transition-colors', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
              {item.label}
              {active && <ChevronRight className="w-3.5 h-3.5 ml-auto text-primary" />}
            </Link>
          )
        })}
      </nav>

      {/* User */}
      <div className="px-3 py-4 space-y-1 border-t border-border">
        <Link to="/profile" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all">
          <User className="w-4 h-4 shrink-0" />
          Профиль
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:bg-red-500/10 hover:text-red-600 transition-all"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          Выйти
        </button>
        <div className="px-3 pt-2">
          <p className="text-xs font-medium text-foreground truncate">{user?.name}</p>
          <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
        </div>
      </div>
    </aside>
  )
}
