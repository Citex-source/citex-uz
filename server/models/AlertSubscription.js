import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const AlertSubscription = sequelize.define('AlertSubscription', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  keywords: { type: DataTypes.JSON, allowNull: false }, // ["machine learning", "медицина"]
  categoryId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  journalId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  frequency: { type: DataTypes.ENUM('daily', 'weekly'), defaultValue: 'weekly' },
  lastNotified: { type: DataTypes.DATE, allowNull: true },
  active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'alert_subscriptions',
  timestamps: true,
})

export default AlertSubscription
