import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Journal = sequelize.define('Journal', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(500), allowNull: false },
  issn: { type: DataTypes.STRING(20), defaultValue: '' },
  color: { type: DataTypes.STRING(10), defaultValue: '#0D9488' },
  cover: { type: DataTypes.STRING(500), defaultValue: '' },
  coverImage: { type: DataTypes.STRING(500), allowNull: true },
  articleCount: { type: DataTypes.INTEGER, defaultValue: 0 },
  description: { type: DataTypes.TEXT, allowNull: true },
  categoryId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
}, {
  tableName: 'journals',
})

Journal.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default Journal
