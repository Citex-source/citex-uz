import { useEffect, lazy, Suspense, Component } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { Sparkles } from 'lucide-react'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

const LoadingSpinner = () => (
  <div className="flex h-screen items-center justify-center bg-background" style={{ animation: 'fadeIn 0.25s ease-out' }}>
    <div className="relative w-16 h-16 flex items-center justify-center">
      <div className="absolute inset-0 rounded-full border-[3px] border-primary/15" />
      <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-primary animate-spin" />
      <Sparkles className="w-6 h-6 text-primary" style={{ animation: 'pulseGlow 1.4s ease-in-out infinite' }} />
    </div>
  </div>
)

// Error boundary for lazy chunks — retry on load failure
class ChunkErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false } }
  static getDerivedStateFromError() { return { hasError: true } }
  componentDidCatch(err) {
    if (err?.name === 'ChunkLoadError' || err?.message?.includes('Loading chunk') || err?.message?.includes('dynamically imported')) {
      const reloaded = sessionStorage.getItem('chunk_reload')
      if (!reloaded) { sessionStorage.setItem('chunk_reload', '1'); window.location.reload() }
    }
  }
  render() {
    if (this.state.hasError) return (
      <div className="flex h-screen items-center justify-center flex-col gap-4">
        <p className="text-muted-foreground">Ошибка загрузки страницы</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-primary text-white rounded-md">Обновить</button>
      </div>
    )
    return this.props.children
  }
}

import Layout from './components/layout/Layout'
import CookieBanner from './components/legal/CookieBanner'
import LangSuggestBanner from './components/legal/LangSuggestBanner'
import NotFoundPage from './pages/NotFoundPage'
import ProtectedRoute from './components/auth/ProtectedRoute'
import AdminRoute from './components/auth/AdminRoute'

// Homepage — static (entry point, always needed)
import HomePage from './pages/HomePage'

// Public pages — kept after 2026-05-29 редукция
const BlogPage = lazy(() => import('./pages/BlogPage').then(m => ({ default: m.BlogPage })))
const AboutPage = lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })))
const ArticlePage = lazy(() => import('./pages/ArticlePage').then(m => ({ default: m.ArticleDetailPage })))
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'))

// Auth pages
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'

// Static imports for lightweight protected pages
import { ProfilePage } from './pages/ProfilePage'
import PaymentSuccessPage from './pages/PaymentSuccessPage'
import PaymentFailurePage from './pages/PaymentFailurePage'
import PricingPage from './pages/PricingPage'
import FaqPage from './pages/FaqPage'

// Lazy-loaded protected pages (researcher tools + checkout + AI)
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'))
const AiChatPage = lazy(() => import('./pages/AiChatPage'))
const ReferenceCheckPage = lazy(() => import('./pages/ReferenceCheckPage'))
const PlagiarismPage = lazy(() => import('./pages/PlagiarismPage'))
const BibliographyPage = lazy(() => import('./pages/BibliographyPage'))
const CitationImportPage = lazy(() => import('./pages/CitationImportPage'))
const ToolsPage = lazy(() => import('./pages/ToolsPage'))
const SimilarityPolicyPage = lazy(() => import('./pages/SimilarityPolicyPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const ConsentPage = lazy(() => import('./pages/ConsentPage'))
const CookiePolicyPage = lazy(() => import('./pages/CookiePolicyPage'))
const SupportPage = lazy(() => import('./pages/SupportPage'))
const CmsPage = lazy(() => import('./pages/CmsPage'))

// Admin pages — all lazy
const ModerationPage = lazy(() => import('./pages/admin/ModerationPage'))
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'))
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'))
const ArticlesListPage = lazy(() => import('./pages/admin/ArticlesListPage'))
const ArticleEditPage = lazy(() => import('./pages/admin/ArticleEditPage'))
const JournalsListPage = lazy(() => import('./pages/admin/JournalsListPage'))
const JournalEditPage = lazy(() => import('./pages/admin/JournalEditPage'))
const AuthorsListPage = lazy(() => import('./pages/admin/AuthorsListPage'))
const AuthorEditPage = lazy(() => import('./pages/admin/AuthorEditPage'))
const UsersListPage = lazy(() => import('./pages/admin/UsersListPage'))
const SubscriptionsPage = lazy(() => import('./pages/admin/SubscriptionsPage'))
const AdminCategoriesPage = lazy(() => import('./pages/admin/CategoriesPage'))
const CategoryEditPage = lazy(() => import('./pages/admin/CategoryEditPage'))
const PagesListPage = lazy(() => import('./pages/admin/PagesListPage'))
const PageEditPage = lazy(() => import('./pages/admin/PageEditPage'))
const SeoSettingsPage = lazy(() => import('./pages/admin/SeoSettingsPage'))
const SiteSettingsPage = lazy(() => import('./pages/admin/SiteSettingsPage'))
const AnalyticsPage = lazy(() => import('./pages/admin/AnalyticsPage'))
const UsagePage = lazy(() => import('./pages/admin/UsagePage'))
const LogsPage = lazy(() => import('./pages/admin/LogsPage'))
const RolesPage = lazy(() => import('./pages/admin/RolesPage'))
const OrganizationsListPage = lazy(() => import('./pages/admin/OrganizationsListPage'))
const OrganizationEditPage = lazy(() => import('./pages/admin/OrganizationEditPage'))
const BlogListPage = lazy(() => import('./pages/admin/BlogListPage'))
const BlogEditPage = lazy(() => import('./pages/admin/BlogEditPage'))
const SubscribersPage = lazy(() => import('./pages/admin/SubscribersPage'))
const TicketsPage = lazy(() => import('./pages/admin/TicketsPage'))

function App() {
  return (
    <ChunkErrorBoundary>
    <ScrollToTop />
    <Routes>
      {/* Public routes with Layout */}
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/articles/:id" element={<Suspense fallback={<LoadingSpinner />}><ArticlePage /></Suspense>} />
        <Route path="/blog" element={<Suspense fallback={<LoadingSpinner />}><BlogPage /></Suspense>} />
        <Route path="/blog/:slug" element={<Suspense fallback={<LoadingSpinner />}><BlogPostPage /></Suspense>} />
        <Route path="/about" element={<Suspense fallback={<LoadingSpinner />}><AboutPage /></Suspense>} />
        <Route path="/tools" element={<Suspense fallback={<LoadingSpinner />}><ToolsPage /></Suspense>} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/faq" element={<FaqPage />} />

        {/* Auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Protected */}
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/checkout/:planId" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><CheckoutPage /></ProtectedRoute></Suspense>} />
        <Route path="/payment/success" element={<ProtectedRoute><PaymentSuccessPage /></ProtectedRoute>} />
        <Route path="/payment/failure" element={<ProtectedRoute><PaymentFailurePage /></ProtectedRoute>} />
        <Route path="/reference-check" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><ReferenceCheckPage /></ProtectedRoute></Suspense>} />

        {/* 404 — catch all */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* AI Chat — standalone, no Layout footer */}
      <Route path="/ai-chat" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><AiChatPage /></ProtectedRoute></Suspense>} />

      {/* Researcher tools — inside layout */}
      <Route element={<Layout />}>
        <Route path="/plagiarism" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><PlagiarismPage /></ProtectedRoute></Suspense>} />
        <Route path="/bibliography" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><BibliographyPage /></ProtectedRoute></Suspense>} />
        <Route path="/citation-import" element={<Suspense fallback={<LoadingSpinner />}><ProtectedRoute><CitationImportPage /></ProtectedRoute></Suspense>} />
        <Route path="/similarity-policy" element={<Suspense fallback={<LoadingSpinner />}><SimilarityPolicyPage /></Suspense>} />
        <Route path="/privacy" element={<Suspense fallback={<LoadingSpinner />}><PrivacyPage /></Suspense>} />
        <Route path="/terms" element={<Suspense fallback={<LoadingSpinner />}><TermsPage /></Suspense>} />
        <Route path="/consent" element={<Suspense fallback={<LoadingSpinner />}><ConsentPage /></Suspense>} />
        <Route path="/cookie-policy" element={<Suspense fallback={<LoadingSpinner />}><CookiePolicyPage /></Suspense>} />
        <Route path="/support" element={<Suspense fallback={<LoadingSpinner />}><SupportPage /></Suspense>} />
        <Route path="/page/:slug" element={<Suspense fallback={<LoadingSpinner />}><CmsPage /></Suspense>} />
      </Route>

      {/* Admin routes — full, unchanged */}
      <Route path="/admin" element={<Suspense fallback={<LoadingSpinner />}><AdminRoute><AdminLayout /></AdminRoute></Suspense>}>
        <Route index element={<Suspense fallback={<LoadingSpinner />}><DashboardPage /></Suspense>} />
        <Route path="articles" element={<Suspense fallback={<LoadingSpinner />}><ArticlesListPage /></Suspense>} />
        <Route path="articles/new" element={<Suspense fallback={<LoadingSpinner />}><ArticleEditPage /></Suspense>} />
        <Route path="articles/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><ArticleEditPage /></Suspense>} />
        <Route path="journals" element={<Suspense fallback={<LoadingSpinner />}><JournalsListPage /></Suspense>} />
        <Route path="journals/new" element={<Suspense fallback={<LoadingSpinner />}><JournalEditPage /></Suspense>} />
        <Route path="journals/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><JournalEditPage /></Suspense>} />
        <Route path="authors" element={<Suspense fallback={<LoadingSpinner />}><AuthorsListPage /></Suspense>} />
        <Route path="authors/new" element={<Suspense fallback={<LoadingSpinner />}><AuthorEditPage /></Suspense>} />
        <Route path="authors/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><AuthorEditPage /></Suspense>} />
        <Route path="users" element={<Suspense fallback={<LoadingSpinner />}><UsersListPage /></Suspense>} />
        <Route path="subscriptions" element={<Suspense fallback={<LoadingSpinner />}><SubscriptionsPage /></Suspense>} />
        <Route path="blog" element={<Suspense fallback={<LoadingSpinner />}><BlogListPage /></Suspense>} />
        <Route path="blog/new" element={<Suspense fallback={<LoadingSpinner />}><BlogEditPage /></Suspense>} />
        <Route path="blog/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><BlogEditPage /></Suspense>} />
        <Route path="organizations" element={<Suspense fallback={<LoadingSpinner />}><OrganizationsListPage /></Suspense>} />
        <Route path="organizations/new" element={<Suspense fallback={<LoadingSpinner />}><OrganizationEditPage /></Suspense>} />
        <Route path="organizations/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><OrganizationEditPage /></Suspense>} />
        <Route path="categories" element={<Suspense fallback={<LoadingSpinner />}><AdminCategoriesPage /></Suspense>} />
        <Route path="categories/new" element={<Suspense fallback={<LoadingSpinner />}><CategoryEditPage /></Suspense>} />
        <Route path="categories/:id/edit" element={<Suspense fallback={<LoadingSpinner />}><CategoryEditPage /></Suspense>} />
        <Route path="pages" element={<Suspense fallback={<LoadingSpinner />}><PagesListPage /></Suspense>} />
        <Route path="pages/:slug/edit" element={<Suspense fallback={<LoadingSpinner />}><PageEditPage /></Suspense>} />
        <Route path="seo" element={<Suspense fallback={<LoadingSpinner />}><SeoSettingsPage /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<LoadingSpinner />}><SiteSettingsPage /></Suspense>} />
        <Route path="analytics" element={<Suspense fallback={<LoadingSpinner />}><AnalyticsPage /></Suspense>} />
        <Route path="usage" element={<Suspense fallback={<LoadingSpinner />}><UsagePage /></Suspense>} />
        <Route path="logs" element={<Suspense fallback={<LoadingSpinner />}><LogsPage /></Suspense>} />
        <Route path="roles" element={<Suspense fallback={<LoadingSpinner />}><RolesPage /></Suspense>} />
        <Route path="subscribers" element={<Suspense fallback={<LoadingSpinner />}><SubscribersPage /></Suspense>} />
        <Route path="tickets" element={<Suspense fallback={<LoadingSpinner />}><TicketsPage /></Suspense>} />
        <Route path="moderation" element={<Suspense fallback={<LoadingSpinner />}><ModerationPage /></Suspense>} />
      </Route>
    </Routes>
    <CookieBanner />
    <LangSuggestBanner />
    </ChunkErrorBoundary>
  )
}

export default App
