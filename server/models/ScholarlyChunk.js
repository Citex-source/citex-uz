import { DataTypes } from 'sequelize'
import { scholarlyDb as sequelize } from '../config/scholarly-db.js'

const ScholarlyChunk = sequelize.define('ScholarlyChunk', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  workId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  fulltextId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  chunkText: { type: DataTypes.TEXT('long'), allowNull: false },
  chunkType: { type: DataTypes.STRING(50), defaultValue: 'other' },
  sectionTitle: { type: DataTypes.STRING(255), allowNull: true },
  position: { type: DataTypes.INTEGER, defaultValue: 0 },
  charStart: { type: DataTypes.INTEGER, allowNull: true },
  charEnd: { type: DataTypes.INTEGER, allowNull: true },
  tokenCount: { type: DataTypes.INTEGER, allowNull: true },
  embeddingModel: { type: DataTypes.STRING(100), defaultValue: 'intfloat/multilingual-e5-small' },
  evidenceLevel: { type: DataTypes.ENUM('metadata_only', 'abstract_only', 'fulltext'), defaultValue: 'fulltext' },
  sourceOrigin: { type: DataTypes.STRING(50), defaultValue: 'openalex' },
  language: { type: DataTypes.STRING(10), allowNull: true },
  qdrantPointId: { type: DataTypes.STRING(100), allowNull: true },
}, {
  tableName: 'scholarly_chunks',
  timestamps: true,
  updatedAt: false,
  indexes: [
    { fields: ['workId'] },
    { fields: ['fulltextId'] },
    { fields: ['chunkType'] },
    { fields: ['evidenceLevel'] },
    { fields: ['sourceOrigin'] },
  ],
})

export default ScholarlyChunk
