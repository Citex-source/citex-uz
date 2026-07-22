import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Author = sequelize.define('Author', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(255), allowNull: false },
  institution: { type: DataTypes.STRING(500), defaultValue: '' },
  email: { type: DataTypes.STRING(255), defaultValue: '' },
  avatar: { type: DataTypes.STRING(500), defaultValue: '' },
  bio: { type: DataTypes.TEXT },
  location: { type: DataTypes.STRING(255), defaultValue: '' },
  field: { type: DataTypes.STRING(255), defaultValue: '' },
  articles: { type: DataTypes.INTEGER, defaultValue: 0 },
  citations: { type: DataTypes.INTEGER, defaultValue: 0 },
  hIndex: { type: DataTypes.INTEGER, defaultValue: 0 },
  inRating: { type: DataTypes.INTEGER, defaultValue: 0 },
  featured: { type: DataTypes.BOOLEAN, defaultValue: false },
  orcid: { type: DataTypes.STRING(50), defaultValue: '' },
  instagram: { type: DataTypes.STRING(500), defaultValue: '' },
  facebook: { type: DataTypes.STRING(500), defaultValue: '' },
  telegram: { type: DataTypes.STRING(500), defaultValue: '' },
  twitter: { type: DataTypes.STRING(500), defaultValue: '' },
  linkedin: { type: DataTypes.STRING(500), defaultValue: '' },
  website: { type: DataTypes.STRING(500), defaultValue: '' },
  googleScholar: { type: DataTypes.STRING(500), defaultValue: '' },
  scopusId: { type: DataTypes.STRING(100), defaultValue: '' },
  researchGate: { type: DataTypes.STRING(500), defaultValue: '' },
}, {
  tableName: 'authors',
  indexes: [
    { fields: ['featured'] },
    { fields: ['citations'] },
    { fields: ['name'] },
  ],
})

Author.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default Author
