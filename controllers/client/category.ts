import { Request, Response } from 'express'
import { Op, QueryTypes } from 'sequelize'
import sequelize from '../../config/database'
import Category from '../../models/category'

// Hàm tiện ích: Loại bỏ toàn bộ thẻ HTML (từ trình soạn thảo TinyMCE) để hiển thị mô tả gọn gàng trên card
const stripHtml = (html: string | null | undefined): string => {
  if (!html) return ''
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

// [ GET ] /categories - Hiển thị toàn bộ danh mục du lịch
export const index = async (req: Request, res: Response) => {
  try {
    // 1. Điều kiện lọc cơ bản: Chỉ lấy danh mục đang hoạt động và chưa bị xóa mềm
    const where: any = {
      status: 'active',
      deleted: false
    }

    // 2. Xử lý tìm kiếm danh mục theo từ khóa trên thanh URL (?keyword=...)
    const keyword = ((req.query.keyword as string) || '').trim()
    if (keyword) {
      where.title = { [Op.like]: `%${keyword}%` }
    }

    // 3. Truy vấn danh sách danh mục từ MySQL, sắp xếp theo vị trí ưu tiên giảm dần
    const categoriesRaw = await Category.findAll({
      where,
      order: [
        ['position', 'DESC'],
        ['createdAt', 'DESC']
      ]
    })

    // 4. Đếm số lượng tour đang hoạt động thuộc từng danh mục thông qua bảng trung gian tours_categories
    const countsRaw: any[] = await sequelize.query(
      `SELECT tc.category_id, COUNT(t.id) AS total
       FROM tours_categories tc
       INNER JOIN tours t ON tc.tour_id = t.id
       WHERE t.status = 'active' AND t.deleted = 0
       GROUP BY tc.category_id`,
      { type: QueryTypes.SELECT }
    )

    // Chuyển kết quả đếm sang Map (category_id -> số lượng tour) để tra cứu nhanh O(1)
    const countMap = new Map<number, number>()
    countsRaw.forEach((row) => {
      countMap.set(Number(row.category_id), Number(row.total))
    })

    // 5. Chuẩn hóa dữ liệu trước khi gửi sang giao diện Pug
    const categories = categoriesRaw.map((item: any) => {
      const cat = item.toJSON()
      return {
        ...cat,
        description: stripHtml(cat.description), // Làm sạch thẻ HTML trong mô tả
        tourCount: countMap.get(cat.id) || 0     // Gắn số lượng tour (mặc định là 0 nếu chưa có tour)
      }
    })

    // 6. Render trang giao diện danh mục
    res.render('client/pages/categories/index', {
      pageTitle: 'Travel Categories - Browse By Destination & Theme',
      categories,
      totalCategories: categories.length,
      keyword,
      currentPath: '/categories'
    })
  } catch (error) {
    console.error('Categories Page Error:', error)
    // Trả về mảng rỗng để trang không bị crash nếu gặp lỗi truy vấn DB
    res.render('client/pages/categories/index', {
      pageTitle: 'Travel Categories',
      categories: [],
      totalCategories: 0,
      keyword: '',
      currentPath: '/categories'
    })
  }
}