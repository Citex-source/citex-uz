import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

/**
 * UsageLog — persistent token usage tracking per LLM call.
 * Granular row per /ask, /ask-stream, /ask-strict request.
 * For lookup-friendly aggregation, ts is indexed.
 */
const UsageLog = sequelize.define('UsageLog', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  endpoint: { type: DataTypes.STRING(50), allowNull: false }, // 'ask' | 'ask-stream' | 'ask-strict' | 'plagiarism' | ...
  provider: { type: DataTypes.STRING(32), allowNull: true }, // 'openai' | 'gemini' | 'openrouter'
  model: { type: DataTypes.STRING(80), allowNull: true },
  tokensIn: { type: DataTypes.INTEGER, defaultValue: 0 },
  tokensOut: { type: DataTypes.INTEGER, defaultValue: 0 },
  costCents: { type: DataTypes.INTEGER, defaultValue: 0 }, // approximate cost in cents (for billing display)
  tookMs: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: 'usage_logs',
  timestamps: true, // createdAt is the ts; updatedAt unused
  updatedAt: false,
  indexes: [
    { fields: ['userId', 'createdAt'] },
    { fields: ['createdAt'] },
  ],
})

export default UsageLog
