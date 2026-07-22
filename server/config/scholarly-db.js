/**
 * Separate SQLite database for scholarly pipeline.
 * Zero CPU overhead on MySQL, file-based, fast for bulk inserts.
 */

import { Sequelize } from 'sequelize'

const DB_PATH = process.env.SCHOLARLY_DB_PATH || '/root/lend/inlibrary/data/scholarly.sqlite'

export const scholarlyDb = new Sequelize({
  dialect: 'sqlite',
  storage: DB_PATH,
  logging: false,
  pool: { max: 1 }, // SQLite is single-writer
  define: { timestamps: true },
})
