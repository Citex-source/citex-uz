import { DataTypes } from 'sequelize'
import { scholarlyDb as sequelize } from '../config/scholarly-db.js'

const RetrievalEvent = sequelize.define('RetrievalEvent', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },

  chatId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },

  query: { type: DataTypes.TEXT, allowNull: false },
  domain: { type: DataTypes.STRING(50), allowNull: true },
  responseMode: { type: DataTypes.STRING(50), allowNull: true },

  // Source tracking
  retrievedSourceIds: { type: DataTypes.JSON, allowNull: true }, // [{id, origin, evidenceLevel}]
  citedSourceIds: { type: DataTypes.JSON, allowNull: true },     // [{id, origin}]

  // Breakdown
  retrievalOriginBreakdown: { type: DataTypes.JSON, allowNull: true }, // {inlibrary: N, openalex: N, ...}

  // Quality
  qualityGateResult: { type: DataTypes.JSON, allowNull: true },
  citationCount: { type: DataTypes.INTEGER, defaultValue: 0 },

  tookMs: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: 'retrieval_events',
  timestamps: true,
  updatedAt: false,
  indexes: [
    { fields: ['chatId'] },
    { fields: ['userId'] },
    { fields: ['domain'] },
    { fields: ['createdAt'] },
  ],
})

export default RetrievalEvent
