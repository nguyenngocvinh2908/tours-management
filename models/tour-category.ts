import { DataTypes } from 'sequelize'
import sequelize from '../config/database'

const TourCategory = sequelize.define(
  'TourCategory',
  {
    tourId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      field: 'tour_id'
    },
    categoryId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      field: 'category_id'
    }
  },
  {
    tableName: 'tours_categories',
    timestamps: false
  }
)

export default TourCategory