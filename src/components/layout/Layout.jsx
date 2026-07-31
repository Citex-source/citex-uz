import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Footer } from './Footer'
import { ChatWidget } from '../ai/AiChat'
import { TicketWidget } from '../support/TicketWidget'
import { WelcomeBanner } from '../ui/WelcomeBanner'
import { useAuth } from '../../context/AuthContext'
import { BRAND } from '../../config/brand'

export default function Layout() {
  const { user } = useAuth()
  const { pathname } = useLocation()

  useEffect(() => {
    let link = document.querySelector('link[rel="canonical"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'canonical'
      document.head.appendChild(link)
    }
    link.href = `${BRAND.origin}${pathname}`
  }, [pathname])

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Header />
      <WelcomeBanner />
      <main className="flex-1 pt-16">
        <Outlet />
      </main>
      <Footer />
      {user && <ChatWidget />}
      {user && <TicketWidget />}
    </div>
  )
}
