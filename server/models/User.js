import { DataTypes } from 'sequelize'
import bcrypt from 'bcryptjs'
import { sequelize } from '../config/db.js'

const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(255), allowNull: false },
  email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  // password может быть NULL у пользователей зарегистрированных через Google
  password: { type: DataTypes.STRING(255), allowNull: true },
  googleId: { type: DataTypes.STRING(64), allowNull: true, unique: true },
  appleId: { type: DataTypes.STRING(64), allowNull: true, unique: true },
  provider: { type: DataTypes.ENUM('local', 'google', 'apple'), defaultValue: 'local' },
  role: { type: DataTypes.ENUM('user', 'admin', 'superadmin'), defaultValue: 'user' },
  banned: { type: DataTypes.BOOLEAN, defaultValue: false },
  marketingConsent: { type: DataTypes.BOOLEAN, defaultValue: false },
  avatar: { type: DataTypes.STRING(500), defaultValue: '' },
  subscriptionPlan: { type: DataTypes.ENUM('none', 'basic', 'standard', 'premium', 'free', 'pro'), defaultValue: 'none' },
  subscriptionStatus: { type: DataTypes.ENUM('active', 'expired', 'cancelled', 'none'), defaultValue: 'none' },
  subscriptionExpiresAt: { type: DataTypes.DATE, allowNull: true },
  emailVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
  verificationCode: { type: DataTypes.STRING(10), allowNull: true },
  verificationCodeExpires: { type: DataTypes.DATE, allowNull: true },
  verificationAttempts: { type: DataTypes.INTEGER, defaultValue: 0 },
  resetCode: { type: DataTypes.STRING(10), allowNull: true },
  resetCodeExpires: { type: DataTypes.DATE, allowNull: true },
  resetAttempts: { type: DataTypes.INTEGER, defaultValue: 0 },
  tokenVersion: { type: DataTypes.INTEGER, defaultValue: 0 },
}, {
  tableName: 'users',
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        user.password = await bcrypt.hash(user.password, 12)
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        user.password = await bcrypt.hash(user.password, 12)
      }
    },
  },
})

User.prototype.comparePassword = async function (candidatePassword) {
  // Google-only пользователи имеют password=null → bcrypt.compare кинул бы
  // исключение (→ 500 вместо 401). Возвращаем false.
  if (!this.password) return false
  return bcrypt.compare(candidatePassword, this.password)
}

User.prototype.toJSON = function () {
  const values = { ...this.get() }
  delete values.password
  delete values.verificationCode
  delete values.verificationCodeExpires
  delete values.verificationAttempts
  delete values.resetCode
  delete values.resetCodeExpires
  delete values.resetAttempts
  delete values.tokenVersion
  values.subscription = {
    plan: values.subscriptionPlan || 'none',
    status: values.subscriptionStatus || 'none',
    expiresAt: values.subscriptionExpiresAt || null,
  }
  delete values.subscriptionPlan
  delete values.subscriptionStatus
  delete values.subscriptionExpiresAt
  return values
}

export default User
