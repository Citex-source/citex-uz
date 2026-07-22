import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Article = sequelize.define('Article', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  title: { type: DataTypes.TEXT, allowNull: false },
  slug: { type: DataTypes.STRING(300), unique: true },
  journalId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  journalName: { type: DataTypes.STRING(500), defaultValue: '' },
  categoryId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  categoryName: { type: DataTypes.STRING(255), defaultValue: '' },
  abstract: { type: DataTypes.TEXT('long'), allowNull: true },
  metricsCitations: { type: DataTypes.INTEGER, defaultValue: 0 },
  metricsCrossref: { type: DataTypes.INTEGER, defaultValue: 0 },
  metricsScopus: { type: DataTypes.INTEGER, defaultValue: 0 },
  metricsGoogleScholar: { type: DataTypes.INTEGER, defaultValue: 0 },
  views: { type: DataTypes.INTEGER, defaultValue: 0 },
  downloads: { type: DataTypes.INTEGER, defaultValue: 0 },
  issn: { type: DataTypes.STRING(20), defaultValue: '' },
  doi: { type: DataTypes.STRING(255), defaultValue: '' },
  volume: { type: DataTypes.STRING(50), defaultValue: '' },
  pages: { type: DataTypes.STRING(50), defaultValue: '' },
  publishedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  coverImage: { type: DataTypes.STRING(500), defaultValue: '' },
  pdfUrl: { type: DataTypes.STRING(500), defaultValue: '' },
  status: { type: DataTypes.ENUM('draft', 'pending', 'preprint', 'approved', 'rejected'), defaultValue: 'approved' },
  submittedBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  submittedByName: { type: DataTypes.STRING(255), defaultValue: '' },
  submissionNote: { type: DataTypes.TEXT, allowNull: true },
  moderationNote: { type: DataTypes.TEXT, allowNull: true },
  moderatedBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  moderatedAt: { type: DataTypes.DATE, allowNull: true },
  // Plagiarism check fields (auto-filled on submit)
  plagiarismScore: { type: DataTypes.FLOAT, allowNull: true },           // 0-100 (similarity_pct)
  plagiarismVerdict: { type: DataTypes.STRING(20), allowNull: true },    // low/medium/high
  plagiarismCheckedAt: { type: DataTypes.DATE, allowNull: true },
  plagiarismResult: { type: DataTypes.JSON, allowNull: true },           // top sources, verdict info
  // Submission file
  submissionPdfPath: { type: DataTypes.STRING(500), defaultValue: '' },  // server path to uploaded PDF
  // Review workflow stage (separate from final status) — lets editors track
  // "PDF parsed / plagiarism run / reviewer claimed" without collapsing everything
  // into a single 'pending' bucket. preprint visibility requires tech_check_done.
  reviewStage: {
    type: DataTypes.ENUM('uploaded', 'tech_check_done', 'under_review'),
    allowNull: true,
  },
}, {
  tableName: 'articles',
  indexes: [
    { fields: ['status'] },
    { fields: ['publishedAt'] },
    { fields: ['status', 'publishedAt'] },
    { fields: ['submittedBy'] },
    { fields: ['categoryName'] },
    { fields: ['journalId'] },
    { type: 'FULLTEXT', fields: ['title', 'abstract'] },
  ],
  hooks: {
    beforeCreate: (article) => {
      if (!article.slug && article.title) {
        article.slug = article.title
          .toLowerCase()
          .replace(/[^a-zа-яё0-9\s]/gi, '')
          .replace(/\s+/g, '-')
          .substring(0, 80) + '-' + Date.now()
      }
    },
  },
})

Article.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  values.metrics = {
    citations: values.metricsCitations || 0,
    crossref: values.metricsCrossref || 0,
    scopus: values.metricsScopus || 0,
    googleScholar: values.metricsGoogleScholar || 0,
  }
  delete values.metricsCitations
  delete values.metricsCrossref
  delete values.metricsScopus
  delete values.metricsGoogleScholar

  if (this.ArticleAuthors) {
    values.authors = this.ArticleAuthors.map(a => ({ name: a.name, affiliation: a.affiliation || '', email: a.email || '' }))
  } else if (!values.authors) {
    values.authors = []
  }
  if (this.ArticleKeywords) {
    values.keywords = this.ArticleKeywords.map(k => k.keyword)
  } else if (!values.keywords) {
    values.keywords = []
  }
  if (this.ArticleContents) {
    values.content = this.ArticleContents.map(c => ({ heading: c.heading || '', text: c.text || '' }))
  } else if (!values.content) {
    values.content = []
  }
  if (this.ArticleSources) {
    values.sources = this.ArticleSources.map(s => ({ name: s.name || '', url: s.url || '' }))
  } else if (!values.sources) {
    values.sources = []
  }
  if (this.ArticleRelatedCategories) {
    values.relatedCategories = this.ArticleRelatedCategories.map(r => r.categoryName)
  } else if (!values.relatedCategories) {
    values.relatedCategories = []
  }
  if (this.Journal) {
    values.journal = { ...this.Journal.toJSON() }
  }
  return values
}

export default Article
