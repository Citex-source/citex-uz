import { DataTypes } from 'sequelize'
import { scholarlyDb as sequelize } from '../config/scholarly-db.js'

const ScholarlyIngestRun = sequelize.define('ScholarlyIngestRun', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  startedAt: { type: DataTypes.DATE, allowNull: false },
  finishedAt: { type: DataTypes.DATE, allowNull: true },
  sourceName: { type: DataTypes.STRING(100), allowNull: true }, // query or topic
  mode: { type: DataTypes.ENUM('backfill', 'sync', 'reconcile', 'resolve_oa', 'download', 'parse', 'chunk', 'embed', 'full'), defaultValue: 'full' },
  status: { type: DataTypes.ENUM('running', 'success', 'partial', 'failed'), defaultValue: 'running' },
  worksSeen: { type: DataTypes.INTEGER, defaultValue: 0 },
  worksInserted: { type: DataTypes.INTEGER, defaultValue: 0 },
  worksUpdated: { type: DataTypes.INTEGER, defaultValue: 0 },
  oaResolved: { type: DataTypes.INTEGER, defaultValue: 0 },
  fulltextsDownloaded: { type: DataTypes.INTEGER, defaultValue: 0 },
  parseSuccess: { type: DataTypes.INTEGER, defaultValue: 0 },
  parseFailed: { type: DataTypes.INTEGER, defaultValue: 0 },
  chunksCreated: { type: DataTypes.INTEGER, defaultValue: 0 },
  qdrantIndexed: { type: DataTypes.INTEGER, defaultValue: 0 },
  errorsJson: { type: DataTypes.JSON, allowNull: true },
}, {
  tableName: 'scholarly_ingest_runs',
  timestamps: false,
})

export default ScholarlyIngestRun
