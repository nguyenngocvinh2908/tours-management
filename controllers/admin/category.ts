import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Category from '../../models/category'
import Tour from '../../models/tour'
import TourCategory from '../../models/tour-category'
import { generateRandomString } from '../../helpers/generate'
import { createSlug } from '../../helpers/createSlug'
import { getFirstImage } from '../../helpers/handleImageTour'
import { sendExportResponse, parseImportFile } from '../../helpers/importExport'

// 1. [ GET ] /admin/categories - Danh sách Danh mục (Phân trang 10-15 item + Tìm kiếm + Lọc trạng thái + Đếm số Tour)
export const index = async (req: Request, res: Response) => {
  try {
    const keyword = ((req.query.keyword as string) || '').trim()
    const statusFilter = ((req.query.status as string) || 'all').trim()

    const rawLimit = parseInt((req.query.limit as string) || '10', 10)
    const limitItems = [10, 15, 25, 50].includes(rawLimit) ? rawLimit : 10

    const rawPage = parseInt((req.query.page as string) || '1', 10)
    const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

    const whereCondition: any = { deleted: false }
    if (statusFilter !== 'all') whereCondition.status = statusFilter

    if (keyword) {
      whereCondition[Op.or] = [
        { title: { [Op.like]: `%${keyword}%` } },
        { slug: { [Op.like]: `%${keyword}%` } },
        { description: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await Category.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const categoriesRaw: any[] = await Category.findAll({
      where: whereCondition,
      order: [
        ['position', 'DESC'],
        ['createdAt', 'DESC']
      ],
      limit: limitItems,
      offset
    })

    // Đếm số lượng Tour thuộc mỗi danh mục từ bảng tours_categories
    const categories = await Promise.all(
      categoriesRaw.map(async (item: any) => {
        const cat = item.toJSON()
        cat.tourCount = await TourCategory.count({ where: { categoryId: cat.id } })
        return cat
      })
    )

    res.render('admin/pages/categories/index.pug', {
      titlePage: 'Categories Management',
      categories,
      keyword,
      statusFilter,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Categories Index Error:', error)
    res.render('admin/pages/categories/index.pug', {
      titlePage: 'Categories Management',
      categories: [],
      keyword: '',
      statusFilter: 'all',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/categories/detail/:id - Trang xem chi tiết Danh mục & danh sách Tours thuộc danh mục
export const detail = async (req: Request, res: Response) => {
  try {
    const categoryRaw: any = await Category.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!categoryRaw) return res.redirect('/admin/categories')

    const category = categoryRaw.toJSON()

    const links: any[] = await TourCategory.findAll({
      where: { categoryId: category.id },
      raw: true
    })
    const tourIds = links.map((l) => l.tourId)

    let tours: any[] = []
    if (tourIds.length > 0) {
      const toursRaw: any[] = await Tour.findAll({
        where: { id: { [Op.in]: tourIds }, deleted: false },
        order: [['position', 'DESC']]
      })
      tours = toursRaw.map((t: any) => {
        const plain = t.toJSON()
        plain.thumbnail = getFirstImage(plain.images)
        plain.finalPrice = Math.round((plain.price || 0) * (1 - (plain.discount || 0) / 100))
        return plain
      })
    }

    res.render('admin/pages/categories/detail.pug', {
      titlePage: `Category Detail: ${category.title}`,
      category,
      tours
    })
  } catch (error) {
    console.error('Category Detail Error:', error)
    res.redirect('/admin/categories')
  }
}

// 3. [ GET ] /admin/categories/create - Giao diện thêm mới Danh mục
export const createPage = async (req: Request, res: Response) => {
  const totalCategories = await Category.count({ where: { deleted: false } })
  res.render('admin/pages/categories/create.pug', {
    titlePage: 'Create New Category',
    nextPosition: totalCategories + 1
  })
}

// [ POST ] /admin/categories/create - Lưu Danh mục mới (uploadSingle tự gán req.body.image nếu có file)
export const createPost = async (req: Request, res: Response) => {
  try {
    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Category title is required!' })

    const totalCategories = await Category.count()
    const slug = `${createSlug(title)}-${generateRandomString(3)}`
    const image = (req.body.image || req.body.imageUrl || '').trim()

    await Category.create({
      title,
      image,
      description: req.body.description || '',
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
      position: Number(req.body.position) || totalCategories + 1,
      slug,
      deleted: false
    })

    res.json({
      code: 200,
      message: 'New category created successfully!',
      redirectUrl: '/admin/categories'
    })
  } catch (error) {
    console.error('Create Category Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while creating category.' })
  }
}

// 4. [ GET ] /admin/categories/edit/:id - Giao diện chỉnh sửa Danh mục
export const editPage = async (req: Request, res: Response) => {
  try {
    const categoryRaw: any = await Category.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!categoryRaw) return res.redirect('/admin/categories')

    res.render('admin/pages/categories/edit.pug', {
      titlePage: `Edit Category: ${categoryRaw.title}`,
      category: categoryRaw.toJSON()
    })
  } catch (error) {
    console.error('Edit Category Page Error:', error)
    res.redirect('/admin/categories')
  }
}

// [ PATCH ] /admin/categories/edit/:id - Cập nhật Danh mục
export const editPatch = async (req: Request, res: Response) => {
  try {
    const category: any = await Category.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!category) return res.json({ code: 404, message: 'Category not found!' })

    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Category title is required!' })

    const image = (req.body.image || req.body.imageUrl || '').trim()

    await category.update({
      title,
      image,
      description: req.body.description || '',
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
      position: Number(req.body.position) || category.position
    })

    res.json({
      code: 200,
      message: 'Category updated successfully!',
      redirectUrl: '/admin/categories'
    })
  } catch (error) {
    console.error('Update Category Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while updating category.' })
  }
}

// 5. [ DELETE ] /admin/categories/delete/:id - Xóa mềm 1 Danh mục
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const category: any = await Category.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!category) return res.json({ code: 404, message: 'Category not found!' })

    await category.update({ deleted: true, deletedAt: new Date() })
    res.json({ code: 200, message: `Deleted category "${category.title}".` })
  } catch (error) {
    console.error('Delete Category Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete category.' })
  }
}

// 6. [ POST ] /admin/categories/duplicate/:id - Sao chép 1 Danh mục
export const duplicateItem = async (req: Request, res: Response) => {
  try {
    const sourceRaw: any = await Category.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!sourceRaw) return res.json({ code: 404, message: 'Source category not found!' })

    const src = sourceRaw.toJSON()
    const suffix = generateRandomString(2).toLowerCase()

    await Category.create({
      title: `${src.title} (Copy)`,
      image: src.image,
      description: src.description,
      status: 'inactive',
      position: (src.position || 0) + 1,
      slug: `${src.slug}-copy-${suffix}`,
      deleted: false
    })

    res.json({ code: 200, message: `Duplicated "${src.title}" successfully!` })
  } catch (error) {
    console.error('Duplicate Category Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to duplicate category.' })
  }
}

// 7. [ PATCH ] /admin/categories/change-multi - Xóa nhiều / Sao chép nhiều / Đổi trạng thái nhiều
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one category.' })
    }

    const numericIds = ids.map(Number).filter((n) => !isNaN(n))

    switch (type) {
      case 'delete-all': {
        await Category.update(
          { deleted: true, deletedAt: new Date() },
          { where: { id: { [Op.in]: numericIds } } }
        )
        return res.json({
          code: 200,
          message: `Deleted ${numericIds.length} selected categories.`
        })
      }

      case 'duplicate-all': {
        const sources: any[] = await Category.findAll({
          where: { id: { [Op.in]: numericIds }, deleted: false }
        })
        const clonesPayload = sources.map((item: any, idx: number) => {
          const src = item.toJSON()
          const suffix = generateRandomString(2).toLowerCase()
          return {
            title: `${src.title} (Copy)`,
            image: src.image,
            description: src.description,
            status: 'inactive',
            position: (src.position || 0) + idx + 1,
            slug: `${src.slug}-copy-${suffix}`,
            deleted: false
          }
        })
        await Category.bulkCreate(clonesPayload)
        return res.json({
          code: 200,
          message: `Duplicated ${clonesPayload.length} selected categories.`
        })
      }

      case 'active':
      case 'inactive': {
        await Category.update({ status: type }, { where: { id: { [Op.in]: numericIds } } })
        return res.json({
          code: 200,
          message: `Updated status to "${type}" for ${numericIds.length} categories.`
        })
      }

      default:
        return res.json({ code: 400, message: 'Unsupported bulk action!' })
    }
  } catch (error) {
    console.error('Change Multi Categories Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 8. [ GET ] /admin/categories/export - Xuất Excel, JSON, XML qua helpers/importExport.ts
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()

    const whereCondition: any = { deleted: false }
    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const categoriesRaw: any[] = await Category.findAll({
      where: whereCondition,
      order: [['position', 'DESC']]
    })

    const rows = categoriesRaw.map((item: any) => {
      const c = item.toJSON()
      return {
        title: c.title || '',
        slug: c.slug || '',
        image: c.image || '',
        description: c.description || '',
        status: c.status || 'active',
        position: c.position || 1
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'categories-export',
      sheetName: 'Categories',
      xmlRootTag: 'categories',
      xmlItemTag: 'category'
    })
  } catch (error) {
    console.error('Export Categories Error:', error)
    res.status(500).send('Export failed.')
  }
}

// 9. [ POST ] /admin/categories/import - Nhập Excel, JSON, XML qua helpers/importExport.ts
export const importData = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, message: 'Please select a valid .xlsx, .json, or .xml file.' })
    }

    const rawRecords = await parseImportFile(req.file, 'categories', 'category')
    if (!rawRecords.length) {
      return res.json({ code: 400, message: 'Uploaded file contains no category records.' })
    }

    const baseCount = await Category.count()
    const validCategories = rawRecords
      .filter((r) => r && r.title)
      .map((r, idx) => {
        const title = String(r.title).trim()
        const suffix = generateRandomString(2).toLowerCase()
        return {
          title,
          slug: `${createSlug(title)}-${suffix}`,
          image: r.image ? String(r.image).trim() : '',
          description: r.description ? String(r.description) : '',
          status: r.status === 'inactive' ? 'inactive' : 'active',
          position: Number(r.position) || baseCount + idx + 1,
          deleted: false
        }
      })

    await Category.bulkCreate(validCategories)

    res.json({
      code: 200,
      message: `Successfully imported ${validCategories.length} categories!`
    })
  } catch (error: any) {
    if (error.message === 'UNSUPPORTED_FORMAT') {
      return res.json({
        code: 400,
        message: 'Unsupported file format! Only .xlsx, .json, and .xml are accepted.'
      })
    }
    console.error('Import Categories Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to parse or import file.' })
  }
}