import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ChatMessage = sequelize.define('ChatMessage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  chatId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  role: { type: DataTypes.ENUM('user', 'assistant'), allowNull: false },
  text: { type: DataTypes.TEXT('long'), allowNull: false },
  sources: { type: DataTypes.JSON, defaultValue: null },
  tookMs: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: 'chat_messages',
  timestamps: true,
  updatedAt: false,
  indexes: [
    { fields: ['chatId'] },
  ],
})

export default ChatMessage
