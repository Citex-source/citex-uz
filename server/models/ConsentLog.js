import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

// Аудит согласий (Согласие §6.1, Cookie Policy §3.4): дата/время, версия текста, ID/сессия, IP.
const ConsentLog = sequelize.define('ConsentLog', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  type: { type: DataTypes.STRING(32), allowNull: false }, // account | cookie | marketing
  version: { type: DataTypes.STRING(32), defaultValue: '' },
  granted: { type: DataTypes.BOOLEAN, defaultValue: true },
  categories: { type: DataTypes.TEXT, allowNull: true }, // JSON для cookie-категорий
  ip: { type: DataTypes.STRING(45), defaultValue: '' },
  userAgent: { type: DataTypes.STRING(500), defaultValue: '' },
}, {
  tableName: 'consent_logs',
  updatedAt: false, // записи иммутабельны — только createdAt
  indexes: [
    { fields: ['userId'] },
    { fields: ['type'] },
    { fields: ['createdAt'] },
  ],
})

export default ConsentLog
