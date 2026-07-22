import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ArticleContent = sequelize.define('ArticleContent', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  heading: { type: DataTypes.STRING(500), defaultValue: '' },
  text: { type: DataTypes.TEXT('long'), allowNull: true },
  sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
}, {
  tableName: 'article_content',
  timestamps: false,
  indexes: [{ fields: ['articleId'] }],
})

export default ArticleContent
