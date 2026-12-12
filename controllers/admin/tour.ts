import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Tour from '../../models/tour'
import Category from '../../models/category'
import TourCategory from '../../models/tour-category'
import { generateRandomString } from '../../helpers/generate'
import { getFirstImage, getAllImages } from '../../helpers/handleImageTour'
import { sendExportResponse, parseImportFile } from '../../helpers/importExport'
import { createSlug } from '../../helpers/createSlug'

// 1. [ GET ] /admin/tours - Danh sách Tours (Phân trang 10-15 item + Tìm kiếm đa trường + Lọc trạng thái)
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
        { code: { [Op.like]: `%${keyword}%` } },
        { information: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await Tour.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const toursRaw: any[] = await Tour.findAll({
      where: whereCondition,
      order: [
        ['position', 'DESC'],
        ['createdAt', 'DESC']
      ],
      limit: limitItems,
      offset
    })

    const tours = toursRaw.map((item: any) => {
      const tour = item.toJSON()
      tour.thumbnail = getFirstImage(tour.images)
      tour.finalPrice = Math.round((tour.price || 0) * (1 - (tour.discount || 0) / 100))
      return tour
    })

    res.render('admin/pages/tours/index.pug', {
      titlePage: 'Tours Management',
      tours,
      keyword,
      statusFilter,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Tours Index Error:', error)
    res.render('admin/pages/tours/index.pug', {
      titlePage: 'Tours Management',
      tours: [],
      keyword: '',
      statusFilter: 'all',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/tours/detail/:id - Trang xem chi tiết Tour (detail.pug)
export const detail = async (req: Request, res: Response) => {
  try {
    const tourRaw: any = await Tour.findOne({ where: { id: req.params.id, deleted: false } })
    if (!tourRaw) {
      return res.redirect('/admin/tours')
    }

    const tour = tourRaw.toJSON()
    tour.thumbnail = getFirstImage(tour.images)
    tour.imagesList = getAllImages(tour.images)
    tour.finalPrice = Math.round((tour.price || 0) * (1 - (tour.discount || 0) / 100))

    const tourCat: any = await TourCategory.findOne({ where: { tourId: tour.id }, raw: true })
    let categoryTitle = 'Uncategorized'
    if (tourCat) {
      const cat: any = await Category.findOne({
        where: { id: tourCat.categoryId, deleted: false },
        raw: true
      })
      if (cat) categoryTitle = cat.title
    }

    // Gán trực tiếp vào object tour để khớp với biến tour.categoryTitle trong detail.pug
    tour.categoryTitle = categoryTitle

    res.render('admin/pages/tours/detail.pug', {
      titlePage: `Tour Detail: ${tour.title}`,
      tour,
      categoryTitle
    })
  } catch (error) {
    console.error('Tour Detail Error:', error)
    res.redirect('/admin/tours')
  }
}

// 3. [ GET ] /admin/tours/create - Giao diện thêm mới
export const createPage = async (req: Request, res: Response) => {
  const [categories, totalTours] = await Promise.all([
    Category.findAll({ where: { deleted: false, status: 'active' }, raw: true }),
    Tour.count({ where: { deleted: false } })
  ])

  res.render('admin/pages/tours/create.pug', {
    titlePage: 'Create New Tour',
    categories,
    nextPosition: totalTours + 1
  })
}

// [ POST ] /admin/tours/create - Lưu Tour mới (hỗ trợ upload file Cloudinary + URL text)
export const createPost = async (req: Request, res: Response) => {
  try {
    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Tour title is required!' })

    const totalTours = await Tour.count()
    const code = (req.body.code || '').trim() || `TOUR${String(totalTours + 1).padStart(4, '0')}`
    const slug = `${createSlug(title)}-${generateRandomString(3)}`

    const urlList =
      typeof req.body.imageUrls === 'string'
        ? req.body.imageUrls.split('\n').map((u: string) => u.trim()).filter(Boolean)
        : []
    const uploadedList = Array.isArray(req.body.uploadedImages) ? req.body.uploadedImages : []
    const finalImages = [...uploadedList, ...urlList]

    const newTour: any = await Tour.create({
      title,
      code,
      slug,
      price: Number(req.body.price) || 0,
      discount: Number(req.body.discount) || 0,
      stock: Number(req.body.stock) || 10,
      timeStart: req.body.timeStart ? new Date(req.body.timeStart) : new Date(),
      images: JSON.stringify(finalImages),
      information: req.body.information || '',
      schedule: req.body.schedule || '',
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
      position: Number(req.body.position) || totalTours + 1,
      deleted: false
    })

    if (req.body.categoryId) {
      await TourCategory.create({
        tourId: newTour.id,
        categoryId: Number(req.body.categoryId)
      })
    }

    res.json({
      code: 200,
      message: 'New tour created successfully!',
      redirectUrl: '/admin/tours'
    })
  } catch (error) {
    console.error('Create Tour Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while creating tour.' })
  }
}

// 4. [ GET ] /admin/tours/edit/:id - Giao diện chỉnh sửa
export const editPage = async (req: Request, res: Response) => {
  try {
    const tourRaw: any = await Tour.findOne({ where: { id: req.params.id, deleted: false } })
    if (!tourRaw) return res.redirect('/admin/tours')

    const tour = tourRaw.toJSON()
    const existingImages = getAllImages(tour.images).filter((u) => u !== '/images/default-tour.jpg')
    tour.imageUrlsText = existingImages.join('\n')

    const [categories, tourCat] = await Promise.all([
      Category.findAll({ where: { deleted: false }, raw: true }),
      TourCategory.findOne({ where: { tourId: tour.id }, raw: true }) as Promise<any>
    ])

    res.render('admin/pages/tours/edit.pug', {
      titlePage: `Edit Tour: ${tour.title}`,
      tour,
      categories,
      selectedCategoryId: tourCat ? tourCat.categoryId : null
    })
  } catch (error) {
    console.error('Edit Tour Page Error:', error)
    res.redirect('/admin/tours')
  }
}

// [ PATCH ] /admin/tours/edit/:id - Cập nhật Tour
export const editPatch = async (req: Request, res: Response) => {
  try {
    const tour: any = await Tour.findOne({ where: { id: req.params.id, deleted: false } })
    if (!tour) return res.json({ code: 404, message: 'Tour not found!' })

    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Tour title is required!' })

    const urlList =
      typeof req.body.imageUrls === 'string'
        ? req.body.imageUrls.split('\n').map((u: string) => u.trim()).filter(Boolean)
        : []
    const uploadedList = Array.isArray(req.body.uploadedImages) ? req.body.uploadedImages : []
    const finalImages = [...uploadedList, ...urlList]

    await tour.update({
      title,
      code: (req.body.code || tour.code).trim(),
      price: Number(req.body.price) || 0,
      discount: Number(req.body.discount) || 0,
      stock: Number(req.body.stock) || 0,
      timeStart: req.body.timeStart ? new Date(req.body.timeStart) : tour.timeStart,
      images: JSON.stringify(finalImages),
      information: req.body.information || '',
      schedule: req.body.schedule || '',
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
      position: Number(req.body.position) || tour.position
    })

    await TourCategory.destroy({ where: { tourId: tour.id } })
    if (req.body.categoryId) {
      await TourCategory.create({
        tourId: tour.id,
        categoryId: Number(req.body.categoryId)
      })
    }

    res.json({
      code: 200,
      message: 'Tour updated successfully!',
      redirectUrl: '/admin/tours'
    })
  } catch (error) {
    console.error('Update Tour Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while updating tour.' })
  }
}

// 5. [ DELETE ] /admin/tours/delete/:id - Xóa mềm 1 bản ghi
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const tour: any = await Tour.findOne({ where: { id: req.params.id, deleted: false } })
    if (!tour) return res.json({ code: 404, message: 'Tour not found!' })

    await tour.update({ deleted: true, deletedAt: new Date() })
    res.json({ code: 200, message: `Deleted tour "${tour.title}".` })
  } catch (error) {
    console.error('Delete Tour Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete tour.' })
  }
}

// 6. [ POST ] /admin/tours/duplicate/:id - Sao chép 1 bản ghi
export const duplicateItem = async (req: Request, res: Response) => {
  try {
    const sourceRaw: any = await Tour.findOne({ where: { id: req.params.id, deleted: false } })
    if (!sourceRaw) return res.json({ code: 404, message: 'Source tour not found!' })

    const src = sourceRaw.toJSON()
    const suffix = generateRandomString(2).toUpperCase()

    await Tour.create({
      title: `${src.title} (Copy)`,
      code: `${src.code}-${suffix}`,
      slug: `${src.slug}-copy-${suffix.toLowerCase()}`,
      price: src.price,
      discount: src.discount,
      stock: src.stock,
      timeStart: src.timeStart,
      images: src.images,
      information: src.information,
      schedule: src.schedule,
      status: 'inactive',
      position: (src.position || 0) + 1,
      deleted: false
    })

    res.json({ code: 200, message: `Duplicated "${src.title}" successfully!` })
  } catch (error) {
    console.error('Duplicate Tour Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to duplicate tour.' })
  }
}

// 7. [ PATCH ] /admin/tours/change-multi - Xóa nhiều / Sao chép nhiều / Đổi trạng thái nhiều
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one record.' })
    }

    const numericIds = ids.map(Number).filter((n) => !isNaN(n))

    switch (type) {
      case 'delete-all': {
        await Tour.update(
          { deleted: true, deletedAt: new Date() },
          { where: { id: { [Op.in]: numericIds } } }
        )
        return res.json({ code: 200, message: `Deleted ${numericIds.length} selected tours.` })
      }

      case 'duplicate-all': {
        const sources: any[] = await Tour.findAll({
          where: { id: { [Op.in]: numericIds }, deleted: false }
        })
        const clonesPayload = sources.map((item: any, idx: number) => {
          const src = item.toJSON()
          const suffix = generateRandomString(2).toUpperCase()
          return {
            title: `${src.title} (Copy)`,
            code: `${src.code}-${suffix}`,
            slug: `${src.slug}-copy-${suffix.toLowerCase()}`,
            price: src.price,
            discount: src.discount,
            stock: src.stock,
            timeStart: src.timeStart,
            images: src.images,
            information: src.information,
            schedule: src.schedule,
            status: 'inactive',
            position: (src.position || 0) + idx + 1,
            deleted: false
          }
        })
        await Tour.bulkCreate(clonesPayload)
        return res.json({ code: 200, message: `Duplicated ${clonesPayload.length} selected tours.` })
      }

      case 'active':
      case 'inactive': {
        await Tour.update({ status: type }, { where: { id: { [Op.in]: numericIds } } })
        return res.json({
          code: 200,
          message: `Updated status to "${type}" for ${numericIds.length} tours.`
        })
      }

      default:
        return res.json({ code: 400, message: 'Unsupported bulk action!' })
    }
  } catch (error) {
    console.error('Change Multi Tours Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 8. [ GET ] /admin/tours/export - Xuất Excel, JSON, XML qua helpers/importExport.ts
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()

    const whereCondition: any = { deleted: false }
    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const toursRaw: any[] = await Tour.findAll({
      where: whereCondition,
      order: [['position', 'DESC']]
    })

    const rows = toursRaw.map((item: any) => {
      const t = item.toJSON()
      return {
        code: t.code || '',
        title: t.title || '',
        price: t.price || 0,
        discount: t.discount || 0,
        stock: t.stock || 0,
        status: t.status || 'active',
        position: t.position || 1,
        images: typeof t.images === 'string' ? t.images : JSON.stringify(t.images || []),
        information: t.information || '',
        schedule: t.schedule || ''
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'tours-export',
      sheetName: 'Tours',
      xmlRootTag: 'tours',
      xmlItemTag: 'tour'
    })
  } catch (error) {
    console.error('Export Tours Error:', error)
    res.status(500).send('Export failed.')
  }
}

// 9. [ POST ] /admin/tours/import - Nhập Excel, JSON, XML qua helpers/importExport.ts
export const importData = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, message: 'Please select a valid .xlsx, .json, or .xml file.' })
    }

    const rawRecords = await parseImportFile(req.file, 'tours', 'tour')
    if (!rawRecords.length) {
      return res.json({ code: 400, message: 'Uploaded file contains no tour records.' })
    }

    const baseCount = await Tour.count()
    const validTours = rawRecords
      .filter((r) => r && r.title)
      .map((r, idx) => {
        const title = String(r.title).trim()
        const suffix = generateRandomString(2).toUpperCase()
        const baseCode = r.code
          ? String(r.code).trim()
          : `IMP${String(baseCount + idx + 1).padStart(4, '0')}`
        return {
          title,
          code: `${baseCode}-${suffix}`,
          slug: `${createSlug(title)}-${suffix.toLowerCase()}`,
          price: Number(r.price) || 0,
          discount: Number(r.discount) || 0,
          stock: Number(r.stock) || 10,
          timeStart: new Date(),
          images: r.images ? String(r.images) : '[]',
          information: r.information ? String(r.information) : '',
          schedule: r.schedule ? String(r.schedule) : '',
          status: r.status === 'inactive' ? 'inactive' : 'active',
          position: Number(r.position) || baseCount + idx + 1,
          deleted: false
        }
      })

    await Tour.bulkCreate(validTours)

    res.json({
      code: 200,
      message: `Successfully imported ${validTours.length} tours!`
    })
  } catch (error: any) {
    if (error.message === 'UNSUPPORTED_FORMAT') {
      return res.json({
        code: 400,
        message: 'Unsupported file format! Only .xlsx, .json, and .xml are accepted.'
      })
    }
    console.error('Import Tours Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to parse or import file.' })
  }
}