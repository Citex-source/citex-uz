import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || '/api'

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Track in-flight refresh so concurrent 401s share one request.
let refreshInFlight = null

function getStoredToken() {
  return localStorage.getItem('token') || sessionStorage.getItem('token')
}
function setStoredToken(token) {
  if (localStorage.getItem('token')) localStorage.setItem('token', token)
  else sessionStorage.setItem('token', token)
}
function clearStoredToken() {
  localStorage.removeItem('token')
  sessionStorage.removeItem('token')
}

async function tryRefreshToken() {
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = (async () => {
    try {
      const token = getStoredToken()
      if (!token) return null
      // Direct axios call to bypass interceptors (no infinite loop on /refresh 401)
      const resp = await axios.post(`${BASE_URL}/auth/refresh`, {}, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      })
      const newToken = resp.data?.token
      if (newToken) {
        setStoredToken(newToken)
        return newToken
      }
      return null
    } catch {
      return null
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const status = err.response?.status
    const url = err.config?.url || ''
    const isPublicEndpoint = url.includes('/articles') || url.includes('/journals') || url.includes('/authors') || url.includes('/categories') || url.includes('/blog') || url.includes('/stats') || url.includes('/pages') || url.includes('/settings') || url.includes('/search') || url.includes('/organizations')

    if (status === 401 && !isPublicEndpoint && !err.config?._retry && !url.includes('/auth/refresh') && !url.includes('/auth/login')) {
      err.config._retry = true
      const newToken = await tryRefreshToken()
      if (newToken) {
        err.config.headers.Authorization = `Bearer ${newToken}`
        return api.request(err.config)
      }
      // refresh failed — fall through to the original logout flow
      clearStoredToken()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    } else if (status === 401 && !isPublicEndpoint) {
      clearStoredToken()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  loginGoogle: (credential, opts = {}) => api.post('/auth/google', {
    credential,
    marketingConsent: !!opts.marketingConsent,
    consentVersion: opts.consentVersion || '2026.07',
  }),
  loginApple: (idToken, opts = {}) => api.post('/auth/apple', {
    id_token: idToken,
    user: opts.appleUser,
    marketingConsent: !!opts.marketingConsent,
    consentVersion: opts.consentVersion || '2026.07',
  }),
  linkGoogle: (credential) => api.post('/auth/google/link', { credential }),
  unlinkGoogle: () => api.post('/auth/google/unlink'),
  register: (name, email, password, opts = {}) => api.post('/auth/register', {
    name, email, password,
    marketingConsent: !!opts.marketingConsent,
    consentVersion: '2026.07',
  }),
  me: () => api.get('/auth/me'),
  refresh: () => api.post('/auth/refresh'),
  updateMe: (data) => api.put('/auth/me', data),
  verifyEmail: (email, code) => api.post('/auth/verify-email', { email, code }),
  resendCode: (email) => api.post('/auth/resend-code', { email }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (email, code, password) => api.post('/auth/reset-password', { email, code, newPassword: password }),
  requestChangePasswordCode: (currentPassword) => api.post('/auth/change-password-code', { currentPassword }),
  changePassword: (code, newPassword) => api.put('/auth/change-password', { code, newPassword }),
}

export const articlesApi = {
  list: (params) => api.get('/articles', { params }),
  get: (id) => api.get(`/articles/${id}`),
  create: (data) => api.post('/articles', data),
  update: (id, data) => api.put(`/articles/${id}`, data),
  delete: (id) => api.delete(`/articles/${id}`),
  download: (id) => api.post(`/articles/${id}/download`),
  translate: (id, to) => api.post(`/articles/${id}/translate?to=${encodeURIComponent(to)}`),
}

export const authorsApi = {
  list: (params) => api.get('/authors', { params }),
  get: (id) => api.get(`/authors/${id}`),
  articles: (id, params) => api.get(`/authors/${id}/articles`, { params }),
  create: (data) => api.post('/authors', data),
  update: (id, data) => api.put(`/authors/${id}`, data),
  delete: (id) => api.delete(`/authors/${id}`),
}

export const journalsApi = {
  list: (params) => api.get('/journals', { params }),
  get: (id) => api.get(`/journals/${id}`),
  create: (data) => api.post('/journals', data),
  update: (id, data) => api.put(`/journals/${id}`, data),
  delete: (id) => api.delete(`/journals/${id}`),
}

export const categoriesApi = {
  list: () => api.get('/categories'),
  get: (id) => api.get(`/categories/${id}`),
  create: (data) => api.post('/categories', data),
  update: (id, data) => api.put(`/categories/${id}`, data),
  delete: (id) => api.delete(`/categories/${id}`),
}

export const organizationsApi = {
  list: () => api.get('/organizations'),
  create: (data) => api.post('/organizations', data),
  update: (id, data) => api.put(`/organizations/${id}`, data),
  delete: (id) => api.delete(`/organizations/${id}`),
}

export const blogApi = {
  list: () => api.get('/blog'),
  get: (slug) => api.get(`/blog/${slug}`),
  create: (data) => api.post('/blog', data),
  update: (id, data) => api.put(`/blog/${id}`, data),
  delete: (id) => api.delete(`/blog/${id}`),
}

export const statsApi = {
  public: () => api.get('/stats/public'),
  growth: () => api.get('/stats/growth'),
}

export const usersApi = {
  list: (params) => api.get('/users', { params }),
  updateRole: (id, role) => api.put(`/users/${id}/role`, { role }),
}

export const subscriptionsApi = {
  list: () => api.get('/subscriptions'),
  subscribe: (data) => api.post('/subscriptions', data),
}

export const pagesApi = {
  get: (slug) => api.get(`/pages/${slug}`),
  list: () => api.get('/pages'),
  create: (data) => api.post('/pages', data),
  update: (slug, data) => api.put(`/pages/${slug}`, data),
  delete: (slug) => api.delete(`/pages/${slug}`),
}

export const subscribersApi = {
  subscribe: (email) => api.post('/subscribers', { email }),
  list: (page = 1, limit = 20) => api.get('/subscribers', { params: { page, limit } }),
  delete: (id) => api.delete(`/subscribers/admin/${id}`),
}

export const ticketsApi = {
  create: (data) => api.post('/tickets', data),
  my: (page = 1) => api.get(`/tickets/my?page=${page}`),
  get: (id) => api.get(`/tickets/${id}`),
  sendMessage: (id, data) => api.post(`/tickets/${id}/message`, typeof data === 'string' ? { text: data } : data),
  listAll: (page, status, priority) => api.get('/tickets', { params: { page, status, priority } }),
  updateStatus: (id, status) => api.put(`/tickets/${id}/status`, { status }),
  reply: (id, data) => api.post(`/tickets/${id}/reply`, typeof data === 'string' ? { text: data } : data),
  stats: () => api.get('/tickets/stats'),
  uploadFile: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/upload/ticket', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
}

export const uploadApi = {
  upload: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}
