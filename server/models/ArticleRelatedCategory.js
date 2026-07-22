import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ArticleRelatedCategory = sequelize.define('ArticleRelatedCategory', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  categoryName: { type: DataTypes.STRING(255), allowNull: false },
}, {
  tableName: 'article_related_categories',
  timestamps: false,
  indexes: [{ fields: ['articleId'] }],
})

export default ArticleRelatedCategory
