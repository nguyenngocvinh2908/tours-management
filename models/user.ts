import { DataTypes } from 'sequelize'
import sequelize from '../config/database'
import Role from './role'

const User = sequelize.define(
  'User',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    fullName: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    email: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true
    },
    avatar: {
      type: DataTypes.STRING(255),
      defaultValue: '/uploads/default-avatar.png'
    },
    role: {
      type: DataTypes.STRING(20),
      defaultValue: 'client'
    },
    roleId: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'active'
    },
    tokenUser: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    isEmailVerified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    emailVerifyTokenHash: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    emailVerifyExpires: {
      type: DataTypes.DATE,
      allowNull: true
    },
    resetPasswordTokenHash: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    resetPasswordExpires: {
      type: DataTypes.DATE,
      allowNull: true
    },
    deleted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true
    }
  },
  {
    tableName: 'users',
    timestamps: true
  }
)

User.belongsTo(Role, { foreignKey: 'roleId', as: 'roleInfo' })

export default User