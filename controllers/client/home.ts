import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Tour from '../../models/tour'
import Category from '../../models/category'

const formatTourItem = (item: any) => {
  const tour = item.toJSON()

  let imageList: string[] = []
  if (tour.images) {
    try {
      const parsed = JSON.parse(tour.images)
      imageList = Array.isArray(parsed) ? parsed : [tour.images]
    } catch {
      imageList = tour.images.split(',').map((url: string) => url.trim()).filter(Boolean)
    }
  }

  tour.thumbnail = imageList[0] || '/images/default-tour.jpg'
  tour.priceNew = tour.discount > 0
    ? Math.round(tour.price * (1 - tour.discount / 100))
    : tour.price

  if (tour.timeStart) {
    const d = new Date(tour.timeStart)
    tour.timeStartFormatted = d.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric'
    })
  }

  return tour
}

// [ GET ] /
export const index = async (req: Request, res: Response) => {
  try {
    const categoriesRaw = await Category.findAll({
      where: {
        status: 'active',
        deleted: false
      },
      order: [['position', 'ASC']],
      limit: 6
    })
    const categories = categoriesRaw.map((c) => c.toJSON())

    const hotDealsRaw = await Tour.findAll({
      where: {
        status: 'active',
        deleted: false,
        discount: { [Op.gt]: 0 },
        stock: { [Op.gt]: 0 }
      },
      order: [
        ['discount', 'DESC'],
        ['position', 'DESC']
      ],
      limit: 4
    })
    const hotDeals = hotDealsRaw.map(formatTourItem)

    const featuredToursRaw = await Tour.findAll({
      where: {
        status: 'active',
        deleted: false
      },
      order: [
        ['position', 'DESC'],
        ['createdAt', 'DESC']
      ],
      limit: 8
    })
    const featuredTours = featuredToursRaw.map(formatTourItem)

    res.render('client/pages/home/index', {
      pageTitle: 'Home - Discover Your Next Adventure',
      currentPath: '/home',
      categories,
      hotDeals,
      featuredTours
    })
  } catch (error) {
    console.error('Home Page Error:', error)
    res.render('client/pages/home/index', {
      pageTitle: 'Home',
      currentPath: '/home',
      categories: [],
      hotDeals: [],
      featuredTours: []
    })
  }
}