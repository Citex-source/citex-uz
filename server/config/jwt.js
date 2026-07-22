const secret = process.env.JWT_SECRET

if (!secret) {
  console.error('FATAL: JWT_SECRET не задан. Завершение.')
  process.exit(1)
}

export const JWT_SECRET = secret
export const JWT_EXPIRE = process.env.JWT_EXPIRE || '7d'
