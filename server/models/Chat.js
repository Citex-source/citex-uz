import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Chat = sequelize.define('Chat', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  title: { type: DataTypes.STRING(255), defaultValue: 'Новый чат' },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
}, {
  tableName: 'chats',
  timestamps: true,
  indexes: [
    { fields: ['userId'] },
  ],
  toJSON() {
    const values = { ...this.get() }
    values._id = values.id
    return values
  },
})

export default Chat
