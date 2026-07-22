import { Sequelize } from 'sequelize'

const sequelize = new Sequelize(
  process.env.DB_NAME || 'inlibrary',
  process.env.DB_USER || 'root',
  process.env.DB_PASS || '',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'production' ? false : console.log,
    pool: { max: 6, min: 2, acquire: 30000, idle: 10000 },
    define: {
      timestamps: true,
      underscored: false,
    },
  }
)

const connectDB = async () => {
  try {
    await sequelize.authenticate()
    console.log(`MySQL connected: ${sequelize.config.host}:${sequelize.config.port}/${sequelize.config.database}`)
    // Import all models to register associations before sync
    await import('../models/index.js')
    await sequelize.sync({ alter: false })
    console.log('Database synced')
  } catch (error) {
    console.error(`MySQL error: ${error.message}`)
    process.exit(1)
  }
}

export { sequelize }
export default connectDB
