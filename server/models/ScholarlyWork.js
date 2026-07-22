import { DataTypes } from 'sequelize'
import { scholarlyDb as sequelize } from '../config/scholarly-db.js'

const ScholarlyWork = sequelize.define('ScholarlyWork', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },

  // External IDs
  openalexId: { type: DataTypes.STRING(50), unique: true, allowNull: true },
  doi: { type: DataTypes.STRING(255), allowNull: true },
  crossrefDoi: { type: DataTypes.STRING(255), allowNull: true },

  // Core metadata
  title: { type: DataTypes.TEXT, allowNull: false },
  abstract: { type: DataTypes.TEXT('long'), allowNull: true },
  publicationYear: { type: DataTypes.INTEGER, allowNull: true },
  type: { type: DataTypes.STRING(50), defaultValue: 'article' }, // article, review, book-chapter, dataset, preprint
  language: { type: DataTypes.STRING(10), allowNull: true },

  // Source / venue
  sourceName: { type: DataTypes.STRING(500), allowNull: true }, // journal or venue name
  sourceIssn: { type: DataTypes.STRING(20), allowNull: true },
  volume: { type: DataTypes.STRING(50), allowNull: true },
  issue: { type: DataTypes.STRING(50), allowNull: true },
  pages: { type: DataTypes.STRING(50), allowNull: true },

  // Authors (JSON array of {name, affiliation, orcid})
  authors: { type: DataTypes.JSON, allowNull: true },

  // Institutions (JSON array of {name, country, ror_id})
  institutions: { type: DataTypes.JSON, allowNull: true },

  // Topics / concepts (JSON array of {name, score})
  topics: { type: DataTypes.JSON, allowNull: true },

  // Metrics
  citedByCount: { type: DataTypes.INTEGER, defaultValue: 0 },

  // Open Access
  oaStatus: { type: DataTypes.STRING(20), defaultValue: 'unknown' },
  oaUrl: { type: DataTypes.STRING(1000), allowNull: true },
  oaPdfUrl: { type: DataTypes.STRING(1000), allowNull: true },
  license: { type: DataTypes.STRING(100), allowNull: true },

  // Provenance
  sourceOrigin: { type: DataTypes.ENUM('openalex', 'crossref', 'datacite', 'local', 'manual'), defaultValue: 'openalex' },
  metadataQualityScore: { type: DataTypes.FLOAT, defaultValue: 0 }, // 0-1, computed

  // Full-text status
  fulltextAvailable: { type: DataTypes.BOOLEAN, defaultValue: false },
  evidenceLevel: { type: DataTypes.ENUM('metadata_only', 'abstract_only', 'fulltext'), defaultValue: 'metadata_only' },

  // Linking to local InLibrary article (if exists)
  localArticleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },

  // Ingestion tracking
  ingestedAt: { type: DataTypes.DATE, allowNull: true },
  reconciliationStatus: { type: DataTypes.ENUM('pending', 'crossref_done', 'unpaywall_done', 'fulltext_done', 'complete'), defaultValue: 'pending' },
  lastSyncedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'scholarly_works',
  timestamps: true,
  indexes: [
    { fields: ['doi'] },
    { fields: ['openalexId'] },
    { fields: ['sourceOrigin'] },
    { fields: ['evidenceLevel'] },
    { fields: ['publicationYear'] },
    { fields: ['fulltextAvailable'] },
    { fields: ['reconciliationStatus'] },
    { fields: ['localArticleId'] },
    { type: 'FULLTEXT', fields: ['title'] },
  ],
})

export default ScholarlyWork
