import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const ArticleKeyword = sequelize.define('ArticleKeyword', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  articleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  keyword: { type: DataTypes.STRING(255), allowNull: false },
}, {
  tableName: 'article_keywords',
  timestamps: false,
  indexes: [
    { fields: ['articleId'] },
    { type: 'FULLTEXT', fields: ['keyword'] },
    { name: 'idx_article_keyword', fields: ['keyword'] },
  ],
})

export default ArticleKeyword
