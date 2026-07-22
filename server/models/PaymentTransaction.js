import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

// Универсальная таблица платежей для Click и Cryptomus (Payme — своя payme_transactions).
const PaymentTransaction = sequelize.define('PaymentTransaction', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  provider: { type: DataTypes.ENUM('click', 'cryptomus'), allowNull: false },
  orderId: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  // ID транзакции на стороне провайдера (click_trans_id / cryptomus uuid)
  providerTxId: { type: DataTypes.STRING(255), allowNull: true },
  // Для Click: merchant_prepare_id, который мы вернули на шаге Prepare
  prepareId: { type: DataTypes.STRING(64), allowNull: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  plan: { type: DataTypes.ENUM('basic', 'standard', 'premium', 'free', 'pro'), allowNull: false },
  amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },   // в currency
  currency: { type: DataTypes.STRING(8), defaultValue: 'UZS' },   // UZS (click) / USD (crypto)
  status: { type: DataTypes.STRING(32), defaultValue: 'pending' },// pending / paid / cancelled / failed
  isTrial: { type: DataTypes.BOOLEAN, defaultValue: false },
}, {
  tableName: 'payment_transactions',
  timestamps: true,
  indexes: [{ fields: ['userId'] }, { fields: ['status'] }, { fields: ['provider'] }],
})

export default PaymentTransaction
