import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Category = sequelize.define('Category', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  icon: { type: DataTypes.STRING(50), defaultValue: 'BookOpen' },
  image: { type: DataTypes.STRING(500), allowNull: true },
  articleCount: { type: DataTypes.INTEGER, defaultValue: 0 },
  description: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'categories',
})

Category.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default Category
