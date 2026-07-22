import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const PaymeTransaction = sequelize.define('PaymeTransaction', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  // Payme transaction ID (from Payme side)
  paymeId: { type: DataTypes.STRING(255), allowNull: true, unique: true },
  // Our order ID
  orderId: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  plan: { type: DataTypes.ENUM('basic', 'standard', 'premium', 'free', 'pro'), allowNull: false },
  // Amount in tiyin (1 sum = 100 tiyin)
  amount: { type: DataTypes.BIGINT, allowNull: false },
  // 1=created, 2=paid, -1=cancelled_before_pay, -2=cancelled_after_pay
  state: { type: DataTypes.INTEGER, defaultValue: 0 },
  reason: { type: DataTypes.INTEGER, allowNull: true },
  createTime: { type: DataTypes.BIGINT, allowNull: true },
  performTime: { type: DataTypes.BIGINT, allowNull: true },
  cancelTime: { type: DataTypes.BIGINT, allowNull: true },
}, {
  tableName: 'payme_transactions',
  timestamps: true,
  indexes: [
    { fields: ['userId'] },
    { fields: ['state'] },
    { fields: ['createTime'] },
  ],
})

export default PaymeTransaction
