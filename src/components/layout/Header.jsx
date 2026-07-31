import { useState, useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X, ChevronDown, User, LogOut, Shield, LogIn, Bot, Search, Upload } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useI18n, pick } from '../../i18n/index'
import { BRAND } from '../../config/brand'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const pathname = useLocation().pathname
  const { user, logout } = useAuth()
  const { t, lang, setLang } = useI18n()
  const userMenuRef = useRef(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => { setMobileOpen(false) }, [pathname])

  useEffect(() => {
    const handler = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const navLinks = [
    { label: pick(lang, 'Инструменты', 'Asboblar', 'Tools'), href: '/tools' },
    { label: pick(lang, 'Тарифы', 'Tariflar', 'Pricing'), href: '/pricing' },
    { label: t('nav.blog'), href: '/blog' },
    { label: t('nav.about'), href: '/about' },
  ]

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        scrolled
          ? "bg-card/95 backdrop-blur-md shadow-sm"
          : "bg-card/80 backdrop-blur-sm"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative flex items-center justify-between h-16">

          {/* Logo */}
          <Link to="/" className="flex items-center shrink-0" aria-label={BRAND.name}>
            {BRAND.logo ? (
              <img src={BRAND.logo} alt={BRAND.name} className="h-9 w-auto" />
            ) : (
              <>
                <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center mr-2">
                  <span className="text-white font-bold text-lg leading-none">{BRAND.initials}</span>
                </div>
                <span className="font-bold text-lg text-foreground hidden sm:inline">{BRAND.name}</span>
              </>
            )}
          </Link>

          {/* Desktop nav — centered */}
          <nav className="hidden lg:flex items-center gap-1 bg-muted/60 rounded-full px-2 py-1.5 absolute left-1/2 -translate-x-1/2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className={cn(
                  "px-4 py-1.5 text-sm font-medium rounded-full transition-colors",
                  pathname === link.href || pathname.startsWith(link.href + '/')
                    ? "text-primary bg-card shadow-sm"
                    : "text-foreground/70 hover:text-primary"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-2">
            {user && (
              <Link
                to="/ai-chat"
                className={cn(
                  "hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors",
                  pathname === '/ai-chat'
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                )}
              >
                <Bot className="w-4 h-4" />
                {pick(lang, 'AI Ассистент', 'AI Yordamchi', 'AI Assistant')}
              </Link>
            )}
            {user ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-muted transition-colors"
                >
                  {user.avatar ? (
                    <img src={user.avatar} alt={user.name} className="w-8 h-8 rounded-full object-cover border-2 border-primary/30" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center text-primary text-sm font-bold">
                      {user.name?.[0]?.toUpperCase() ?? 'U'}
                    </div>
                  )}
                  <ChevronDown className={cn("w-3.5 h-3.5 text-muted-foreground transition-transform hidden sm:block", userMenuOpen && "rotate-180")} />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-border bg-card shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-border">
                      <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    </div>
                    <div className="py-1">
                      <Link to="/profile"
                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-primary/5 hover:text-primary transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <User className="w-4 h-4" />
                        {t('auth.profile')}
                      </Link>
                      <Link to="/plagiarism"
                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-amber-500/5 hover:text-amber-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Search className="w-4 h-4" />
                        {pick(lang, 'Проверка заимствований', 'O\'xshashlik tekshiruvi', 'Plagiarism check')}
                      </Link>
                      {(user.role === 'admin' || user.role === 'superadmin') && (
                        <Link to="/admin"
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-primary/5 hover:text-primary transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <Shield className="w-4 h-4" />
                          {t('auth.admin')}
                        </Link>
                      )}
                      <button
                        onClick={() => { logout(); setUserMenuOpen(false) }}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-destructive hover:bg-destructive/5 transition-colors w-full text-left"
                      >
                        <LogOut className="w-4 h-4" />
                        {t('auth.logout')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login"
                className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
              >
                <LogIn className="w-5 h-5" />
              </Link>
            )}

            {/* Language toggle */}
            <button
              onClick={() => setLang(lang === 'ru' ? 'uz' : lang === 'uz' ? 'en' : 'ru')}
              className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold hover:bg-primary-dark transition-colors"
              title={lang === 'ru' ? 'Русский' : lang === 'uz' ? "O‘zbekcha" : 'English'}
            >
              {lang === 'ru' ? 'Ru' : lang === 'uz' ? 'Uz' : 'En'}
            </button>

            {/* Mobile burger */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center text-foreground hover:bg-muted transition-colors"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <>
          <div className="fixed inset-0 bg-background/60 backdrop-blur-sm z-40 lg:hidden" onClick={() => setMobileOpen(false)} />
          <div className="fixed top-16 left-0 right-0 bg-card border-b border-border z-50 lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto shadow-lg">
            <div className="px-4 py-4 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  to={link.href}
                  className={cn(
                    "block px-4 py-3 text-sm font-medium rounded-xl transition-colors",
                    pathname === link.href
                      ? "text-primary bg-primary/10"
                      : "text-foreground hover:text-primary hover:bg-primary/5"
                  )}
                >
                  {link.label}
                </Link>
              ))}
              <div className="pt-4 border-t border-border space-y-2">
                {user ? (
                  <>
                    <Link to="/ai-chat" className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-primary bg-primary/5 hover:bg-primary/10 rounded-xl">
                      <Bot className="w-4 h-4" />{pick(lang, 'AI Ассистент', 'AI Yordamchi', 'AI Assistant')}
                    </Link>
                    <Link to="/plagiarism" className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-amber-700 bg-amber-500/5 hover:bg-amber-500/10 rounded-xl">
                      <Search className="w-4 h-4" />{pick(lang, 'Проверка заимствований', 'O\'xshashlik tekshiruvi', 'Plagiarism check')}
                    </Link>
                    <Link to="/profile" className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-foreground hover:text-primary hover:bg-primary/5 rounded-xl">
                      <User className="w-4 h-4" />{t('auth.profile')}
                    </Link>
                    <button onClick={logout} className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-destructive hover:bg-destructive/5 rounded-xl w-full">
                      <LogOut className="w-4 h-4" />{t('auth.logout')}
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="block px-4 py-3 text-sm font-medium text-foreground hover:text-primary hover:bg-primary/5 rounded-xl">{t('auth.login')}</Link>
                    <Link to="/register" className="block px-4 py-3 text-sm font-medium text-center rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">{t('auth.register')}</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  )
}
