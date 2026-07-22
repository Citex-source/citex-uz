import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const TicketMessage = sequelize.define('TicketMessage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  ticketId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'tickets', key: 'id' } },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' } },
  text: { type: DataTypes.TEXT, allowNull: false },
  isStaff: { type: DataTypes.BOOLEAN, defaultValue: false },
  attachment: { type: DataTypes.STRING(500), allowNull: true, defaultValue: null },
  attachmentName: { type: DataTypes.STRING(255), allowNull: true, defaultValue: null },
}, {
  tableName: 'ticket_messages',
  timestamps: true,
  indexes: [
    { fields: ['ticketId'] },
  ],
})

export default TicketMessage
