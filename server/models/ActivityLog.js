import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ActivityLog = sequelize.define('ActivityLog', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  userName: { type: DataTypes.STRING(255), defaultValue: '' },
  action: { type: DataTypes.STRING(100), allowNull: false },
  target: { type: DataTypes.STRING(500), defaultValue: '' },
  details: { type: DataTypes.TEXT, allowNull: true },
  ip: { type: DataTypes.STRING(45), defaultValue: '' },
}, {
  tableName: 'activity_logs',
  indexes: [
    { fields: ['userId'] },
    { fields: ['createdAt'] },
  ],
})

ActivityLog.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  if (this.User) {
    values.user = this.User.toJSON()
  } else {
    values.user = values.userId
  }
  delete values.userId
  return values
}

export default ActivityLog
