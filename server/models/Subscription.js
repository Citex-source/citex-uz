import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Subscription = sequelize.define('Subscription', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  plan: { type: DataTypes.ENUM('basic', 'standard', 'premium', 'free', 'pro'), allowNull: false },
  price: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.ENUM('active', 'expired', 'cancelled'), defaultValue: 'active' },
  paymentMethod: { type: DataTypes.STRING(100), defaultValue: '' },
  startDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  endDate: { type: DataTypes.DATE, allowNull: true },

  // === Auto-renew (для trial → Standard subscription и обычных renew) ===
  autoRenew: { type: DataTypes.BOOLEAN, defaultValue: true },
  cardToken: { type: DataTypes.STRING(255), allowNull: true },  // Payme card_id для re-charge
  nextChargeAt: { type: DataTypes.DATE, allowNull: true },
  nextChargeAmount: { type: DataTypes.BIGINT, allowNull: true },
  renewAttempts: { type: DataTypes.INTEGER, defaultValue: 0 },
}, {
  tableName: 'subscriptions',
  indexes: [
    { fields: ['userId', 'status'] },
    { fields: ['status', 'endDate'] },
    { fields: ['autoRenew', 'status', 'nextChargeAt'] },
  ],
})

Subscription.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  // Map userId to user (for populate compatibility)
  if (this.User) {
    values.user = this.User.toJSON()
  } else {
    values.user = values.userId
  }
  delete values.userId
  return values
}

export default Subscription
