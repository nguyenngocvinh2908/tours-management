import { Request, Response } from 'express'
import { Op, QueryTypes } from 'sequelize'
import sequelize from '../../config/database'
import Tour from '../../models/tour'
import Category from '../../models/category'
import { getFirstImage, getAllImages } from '../../helpers/handleImageTour'
// Import helper chuyển đổi slug thành tiêu đề có sẵn trong dự án
import { slugToTitle } from '../../helpers/slugToTitle'

// Helper dùng chung để chuẩn hóa dữ liệu 1 tour (ảnh đại diện, giá USD mới, ngày khởi hành)
const formatTourPlain = (raw: any) => {
  // Hỗ trợ cả object thuần (từ sequelize.query) lẫn Sequelize Model Instance
  const tour = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw }

  // Lấy ảnh đầu tiên trong chuỗi JSON images
  tour.thumbnail = getFirstImage(tour.images)

  // Tính giá sau giảm giá (đơn vị USD)
  tour.priceNew = tour.discount > 0
    ? Math.round(tour.price * (1 - tour.discount / 100))
    : tour.price

  // Định dạng ngày khởi hành sang chuẩn tiếng Anh (VD: Sep 10, 2023)
  if (tour.timeStart) {
    tour.timeStartFormatted = new Date(tour.timeStart).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric'
    })
  }

  return tour
}

// [ GET ] /tours - Trang danh sách toàn bộ tour (có lọc, sắp xếp, phân trang)
export const index = async (req: Request, res: Response) => {
  try {
    // Điều kiện mặc định: chỉ lấy tour đang hoạt động và chưa bị xóa mềm
    const where: any = {
      status: 'active',
      deleted: false
    }

    // 1. Lọc theo từ khóa tên tour hoặc mã tour (?keyword=...)
    const keyword = ((req.query.keyword as string) || '').trim()
    if (keyword) {
      where[Op.or] = [
        { title: { [Op.like]: `%${keyword}%` } },
        { code: { [Op.like]: `%${keyword}%` } }
      ]
    }

    // 2. Lọc chỉ lấy các tour đang có khuyến mãi (?discount=true)
    const discountOnly = req.query.discount === 'true'
    if (discountOnly) {
      where.discount = { [Op.gt]: 0 }
    }

    // 3. Lọc theo khoảng giá USD (?priceRange=min-max)
    const priceRange = ((req.query.priceRange as string) || '').trim()
    if (priceRange && priceRange.includes('-')) {
      const [minStr, maxStr] = priceRange.split('-')
      const min = parseInt(minStr)
      const max = parseInt(maxStr)
      if (!isNaN(min) && !isNaN(max)) {
        where.price = { [Op.between]: [min, max] }
      }
    }

    // 4. Xử lý tiêu chí sắp xếp (?sort=...)
    const sort = (req.query.sort as string) || 'position-desc'
    let order: any = [['position', 'DESC'], ['createdAt', 'DESC']]
    switch (sort) {
      case 'price-asc':
        order = [['price', 'ASC']]
        break
      case 'price-desc':
        order = [['price', 'DESC']]
        break
      case 'discount-desc':
        order = [['discount', 'DESC']]
        break
      case 'newest':
        order = [['createdAt', 'DESC']]
        break
    }

    // 5. Phân trang (9 tour / trang)
    const limit = 9
    const currentPage = Math.max(1, parseInt(req.query.page as string) || 1)
    const offset = (currentPage - 1) * limit

    const { count, rows } = await Tour.findAndCountAll({
      where,
      order,
      limit,
      offset
    })

    const tours = rows.map(formatTourPlain)
    const totalPages = Math.ceil(count / limit)

    res.render('client/pages/tours/index', {
      pageTitle: 'All Tours - Explore Our Itineraries',
      tours,
      totalTours: count,
      pagination: { currentPage, totalPages, limit },
      filter: { keyword, discountOnly, priceRange, sort },
      currentPath: '/tours'
    })
  } catch (error) {
    console.error('Tours Page Error:', error)
    res.render('client/pages/tours/index', {
      pageTitle: 'All Tours',
      tours: [],
      totalTours: 0,
      pagination: { currentPage: 1, totalPages: 0, limit: 9 },
      filter: { keyword: '', discountOnly: false, priceRange: '', sort: 'position-desc' },
      currentPath: '/tours'
    })
  }
}

// [ GET ] /tours/detail/:slug - Trang chi tiết 1 tour
export const detail = async (req: Request, res: Response) => {
  try {
    const slug= String(req.params.slug)

    // Tìm tour theo slug trên URL
    const tourRaw = await Tour.findOne({
      where: {
        slug: slug,
        status: 'active',
        deleted: false
      }
    })

    if (!tourRaw) {
      return res.redirect('/tours')
    }

    const tour: any = tourRaw.toJSON()

    // Sử dụng helper slugToTitle để tạo tiêu đề phụ chuẩn từ slug (dùng cho pageTitle hoặc fallback)
    const formattedSlugTitle = slugToTitle(slug)
    if (!tour.title) {
      tour.title = formattedSlugTitle
    }

    // Lấy toàn bộ danh sách ảnh cho Gallery (dùng helper getAllImages)
    tour.images = getAllImages(tour.images)
    tour.thumbnail = tour.images[0]

    // Tính giá sau giảm giá (đơn vị USD)
    tour.priceNew = tour.discount > 0
      ? Math.round(tour.price * (1 - tour.discount / 100))
      : tour.price

    // Định dạng ngày khởi hành đầy đủ thứ, tháng, ngày, năm
    if (tour.timeStart) {
      tour.timeStartFormatted = new Date(tour.timeStart).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        year: 'numeric'
      })
    }

    // Lấy 4 tour gợi ý khác (loại trừ tour hiện tại)
    const relatedRaw = await Tour.findAll({
      where: {
        id: { [Op.ne]: tour.id },
        status: 'active',
        deleted: false
      },
      order: [['position', 'DESC']],
      limit: 4
    })
    const relatedTours = relatedRaw.map(formatTourPlain)

    res.render('client/pages/tours/detail', {
      pageTitle: `${tour.title || formattedSlugTitle} - Tour Details`,
      tour,
      relatedTours
    })
  } catch (error) {
    console.error('Tour Detail Error:', error)
    res.redirect('/tours')
  }
}

// [ GET ] /tours/:slugCategory - Trang danh sách tour theo danh mục
export const category = async (req: Request, res: Response) => {
  try {
    const slugCategory = String(req.params.slugCategory)

    // Tìm thông tin danh mục theo slug
    const categoryRaw = await Category.findOne({
      where: {
        slug: slugCategory,
        status: 'active',
        deleted: false
      }
    })

    if (!categoryRaw) {
      return res.redirect('/categories')
    }

    const categoryData: any = categoryRaw.toJSON()

    // Dùng slugToTitle làm tiêu đề dự phòng nếu danh mục thiếu title
    const formattedCategoryTitle = slugToTitle(slugCategory)
    if (!categoryData.title) {
      categoryData.title = formattedCategoryTitle
    }

    // Loại bỏ thẻ HTML từ TinyMCE trong phần mô tả danh mục
    if (categoryData.description) {
      categoryData.description = categoryData.description
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }

    // Xử lý tiêu chí sắp xếp (?sort=...)
    const sort = (req.query.sort as string) || 'position-desc'
    let orderBySql = 't.position DESC, t.createdAt DESC'
    switch (sort) {
      case 'price-asc':
        orderBySql = 't.price ASC'
        break
      case 'price-desc':
        orderBySql = 't.price DESC'
        break
      case 'discount-desc':
        orderBySql = 't.discount DESC'
        break
      case 'newest':
        orderBySql = 't.createdAt DESC'
        break
    }

    // Truy vấn danh sách tour thuộc danh mục qua bảng trung gian tours_categories
    const toursRaw = await sequelize.query(
      `SELECT t.*
       FROM tours t
       INNER JOIN tours_categories tc ON t.id = tc.tour_id
       WHERE tc.category_id = :categoryId
         AND t.status = 'active'
         AND t.deleted = 0
       ORDER BY ${orderBySql}`,
      {
        replacements: { categoryId: categoryData.id },
        type: QueryTypes.SELECT
      }
    )

    const tours = toursRaw.map(formatTourPlain)

    res.render('client/pages/tours/category', {
      pageTitle: `${categoryData.title || formattedCategoryTitle} - Curated Tours`,
      category: categoryData,
      tours,
      totalTours: tours.length,
      sort
    })
  } catch (error) {
    console.error('Category Tours Error:', error)
    res.redirect('/categories')
  }
}