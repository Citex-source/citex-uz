import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ArticleSource = sequelize.define('ArticleSource', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  name: { type: DataTypes.STRING(255), defaultValue: '' },
  url: { type: DataTypes.STRING(500), defaultValue: '' },
}, {
  tableName: 'article_sources',
  timestamps: false,
  indexes: [{ fields: ['articleId'] }],
})

export default ArticleSource
