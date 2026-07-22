import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Organization = sequelize.define('Organization', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(500), allowNull: false },
  short: { type: DataTypes.STRING(100), defaultValue: '' },
  city: { type: DataTypes.STRING(255), defaultValue: '' },
  authors: { type: DataTypes.INTEGER, defaultValue: 0 },
  articles: { type: DataTypes.INTEGER, defaultValue: 0 },
  logo: { type: DataTypes.STRING(500), defaultValue: '' },
  address: { type: DataTypes.STRING(500), defaultValue: '' },
  phone: { type: DataTypes.STRING(100), defaultValue: '' },
  email: { type: DataTypes.STRING(255), defaultValue: '' },
  website: { type: DataTypes.STRING(500), defaultValue: '' },
  description: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'organizations',
})

Organization.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default Organization
