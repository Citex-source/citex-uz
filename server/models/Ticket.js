import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Ticket = sequelize.define('Ticket', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' } },
  subject: { type: DataTypes.STRING(255), allowNull: false },
  status: { type: DataTypes.ENUM('open', 'in_progress', 'resolved', 'closed'), defaultValue: 'open' },
  priority: { type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'), defaultValue: 'low' },
  category: { type: DataTypes.ENUM('technical', 'billing', 'account', 'similarity_appeal', 'other'), defaultValue: 'other' },
  email: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'tickets',
  timestamps: true,
  indexes: [
    { fields: ['userId'] },
    { fields: ['status'] },
  ],
})

export default Ticket
