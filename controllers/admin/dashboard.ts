import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Tour from '../../models/tour'
import Category from '../../models/category'
import Order from '../../models/order'
import Voucher from '../../models/voucher'
import User from '../../models/user'
import { getFirstImage } from '../../helpers/handleImageTour'

export const index = async (req: Request, res: Response) => {
  try {
    const now = new Date()

    const [
      totalTours,
      activeTours,
      lowStockToursRaw,
      totalCategories,
      totalOrders,
      pendingOrders,
      confirmedOrders,
      paidRevenueRaw,
      recentOrdersRaw,
      activeVouchers,
      totalCustomers,
      totalStaff
    ] = await Promise.all([
      Tour.count({ where: { deleted: false } }),
      Tour.count({ where: { deleted: false, status: 'active' } }),
      Tour.findAll({
        where: { deleted: false, status: 'active', stock: { [Op.lte]: 5 } },
        order: [['stock', 'ASC']],
        limit: 5
      }),
      Category.count({ where: { deleted: false } }),
      Order.count({ where: { deleted: false } }),
      Order.count({ where: { deleted: false, status: 'initial' } }),
      Order.count({ where: { deleted: false, status: 'confirmed' } }),
      Order.sum('totalPrice', { where: { deleted: false, paymentStatus: 'paid' } }),
      Order.findAll({
        where: { deleted: false },
        order: [['createdAt', 'DESC']],
        limit: 6
      }),
      Voucher.count({
        where: {
          status: 1,
          stock: { [Op.gt]: 0 },
          [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }]
        }
      }),
      User.count({ where: { deleted: false, role: 'client' } }),
      User.count({ where: { deleted: false, role: { [Op.in]: ['admin', 'staff'] } } })
    ])

    const lowStockTours = lowStockToursRaw.map((item: any) => {
      const t = item.toJSON()
      t.thumbnail = getFirstImage(t.images)
      return t
    })

    const recentOrders = recentOrdersRaw.map((item: any) => item.toJSON())

    res.render('admin/pages/dashboard/index.pug', {
      titlePage: 'Dashboard & Analytics',
      stats: {
        totalTours,
        activeTours,
        totalCategories,
        totalOrders,
        pendingOrders,
        confirmedOrders,
        totalRevenue: Number(paidRevenueRaw) || 0,
        activeVouchers,
        totalCustomers,
        totalStaff
      },
      lowStockTours,
      recentOrders
    })
  } catch (error) {
    console.error('Admin Dashboard Error:', error)
    res.render('admin/pages/dashboard/index.pug', {
      titlePage: 'Dashboard & Analytics',
      stats: {
        totalTours: 0,
        activeTours: 0,
        totalCategories: 0,
        totalOrders: 0,
        pendingOrders: 0,
        confirmedOrders: 0,
        totalRevenue: 0,
        activeVouchers: 0,
        totalCustomers: 0,
        totalStaff: 0
      },
      lowStockTours: [],
      recentOrders: []
    })
  }
}