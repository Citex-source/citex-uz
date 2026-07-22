import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ArticleAuthor = sequelize.define('ArticleAuthor', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  name: { type: DataTypes.STRING(255), defaultValue: '' },
  affiliation: { type: DataTypes.STRING(500), defaultValue: '' },
  email: { type: DataTypes.STRING(255), defaultValue: '' },
  sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
}, {
  tableName: 'article_authors',
  timestamps: false,
  indexes: [{ fields: ['articleId'] }],
})

export default ArticleAuthor
