import { createContext, useContext, useState, useEffect } from 'react'
import { authApi } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token') || sessionStorage.getItem('token')
    if (token) {
      authApi.me()
        .then((res) => setUser(res.data))
        .catch((err) => {
          console.error('AuthContext session restore error:', err)
          localStorage.removeItem('token')
          sessionStorage.removeItem('token')
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  // Proactive token refresh: every hour silently re-issue the JWT so the
  // session never expires while the tab is open. Server JWT TTL is 8h, so
  // refreshing every 1h gives ~7h safety margin if a refresh attempt fails.
  useEffect(() => {
    if (!user) return
    const intervalId = setInterval(async () => {
      try {
        const res = await authApi.refresh()
        if (res.data?.token) {
          const storage = localStorage.getItem('token') ? localStorage : sessionStorage
          storage.setItem('token', res.data.token)
        }
      } catch (err) {
        // Silent — api.js interceptor handles 401 fallback
        console.warn('proactive refresh failed:', err?.response?.status)
      }
    }, 60 * 60 * 1000)
    return () => clearInterval(intervalId)
  }, [user])

  const login = async (email, password, rememberMe = true) => {
    const res = await authApi.login(email, password)
    const storage = rememberMe ? localStorage : sessionStorage
    storage.setItem('token', res.data.token)
    if (!rememberMe) localStorage.removeItem('token')
    setUser(res.data.user)
    return res.data
  }

  const loginByGoogle = async (credential, rememberMe = true, opts = {}) => {
    const res = await authApi.loginGoogle(credential, opts)
    const storage = rememberMe ? localStorage : sessionStorage
    storage.setItem('token', res.data.token)
    if (!rememberMe) localStorage.removeItem('token')
    setUser(res.data.user)
    return res.data
  }

  const loginByApple = async (idToken, rememberMe = true, opts = {}) => {
    const res = await authApi.loginApple(idToken, opts)
    const storage = rememberMe ? localStorage : sessionStorage
    storage.setItem('token', res.data.token)
    if (!rememberMe) localStorage.removeItem('token')
    setUser(res.data.user)
    return res.data
  }

  const register = async (name, email, password, opts = {}) => {
    const res = await authApi.register(name, email, password, opts)
    return res.data
  }

  const logout = () => {
    localStorage.removeItem('token')
    sessionStorage.removeItem('token')
    setUser(null)
  }

  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin'

  return (
    <AuthContext.Provider value={{ user, setUser, login, loginByGoogle, loginByApple, register, logout, loading, isAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
