import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Page = sequelize.define('Page', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  slug: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  title: { type: DataTypes.STRING(500), allowNull: false },
  content: { type: DataTypes.TEXT('long'), allowNull: true },
  seoMetaTitle: { type: DataTypes.STRING(255), defaultValue: '' },
  seoMetaDescription: { type: DataTypes.TEXT, allowNull: true },
  seoKeywords: { type: DataTypes.STRING(500), defaultValue: '' },
  published: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'pages',
})

Page.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  values.seo = {
    metaTitle: values.seoMetaTitle || '',
    metaDescription: values.seoMetaDescription || '',
    keywords: values.seoKeywords || '',
  }
  delete values.seoMetaTitle
  delete values.seoMetaDescription
  delete values.seoKeywords
  return values
}

export default Page
