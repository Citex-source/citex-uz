import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const Subscriber = sequelize.define('Subscriber', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'subscribers',
})

export default Subscriber
