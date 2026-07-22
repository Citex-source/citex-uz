import { DataTypes } from 'sequelize'
import { scholarlyDb as sequelize } from '../config/scholarly-db.js'

const ScholarlyFulltext = sequelize.define('ScholarlyFulltext', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },

  workId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  doi: { type: DataTypes.STRING(255), allowNull: true },

  // Source of full text
  sourceUrl: { type: DataTypes.STRING(1000), allowNull: true },
  fulltextSourceType: { type: DataTypes.ENUM('pdf', 'html', 'xml', 'txt'), allowNull: true },
  licenseInfo: { type: DataTypes.STRING(255), allowNull: true },

  // Download/parse status
  downloadStatus: { type: DataTypes.STRING(50), defaultValue: 'pending' },
  parseStatus: { type: DataTypes.STRING(50), defaultValue: 'pending' },

  // Content
  rawText: { type: DataTypes.TEXT('long'), allowNull: true },
  sectionMap: { type: DataTypes.JSON, allowNull: true }, // [{title, startOffset, endOffset, type}]

  // Metadata
  wordCount: { type: DataTypes.INTEGER, allowNull: true },
  pageCount: { type: DataTypes.INTEGER, allowNull: true },
  language: { type: DataTypes.STRING(10), allowNull: true },

  // Provenance
  downloadedAt: { type: DataTypes.DATE, allowNull: true },
  parsedAt: { type: DataTypes.DATE, allowNull: true },
  parseError: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'scholarly_fulltexts',
  timestamps: true,
  indexes: [
    { fields: ['workId'] },
    { fields: ['doi'] },
    { fields: ['downloadStatus'] },
    { fields: ['parseStatus'] },
  ],
})

export default ScholarlyFulltext
