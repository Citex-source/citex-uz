import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Settings = sequelize.define('Settings', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  key: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  value: { type: DataTypes.JSON, allowNull: true },
}, {
  tableName: 'settings',
})

Settings.get = async function (key, defaultValue = null) {
  const doc = await this.findOne({ where: { key } })
  return doc ? doc.value : defaultValue
}

Settings.set = async function (key, value) {
  const [doc] = await this.upsert({ key, value })
  return doc
}

Settings.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default Settings
