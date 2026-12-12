import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Voucher from '../../models/voucher'
import Order from '../../models/order'
import { generateRandomString } from '../../helpers/generate'
import { sendExportResponse, parseImportFile } from '../../helpers/importExport'

// Hàm tính nhãn hiệu lực thực tế của Voucher theo ngày & tồn kho
const enrichVoucherMeta = (voucher: any) => {
  const now = new Date()
  const isExpired = voucher.endDate && new Date(voucher.endDate) < now
  const isNotStarted = voucher.startDate && new Date(voucher.startDate) > now

  if (Number(voucher.status) !== 1) {
    voucher.validityState = 'inactive'
    voucher.validityLabel = 'Inactive'
  } else if (isExpired) {
    voucher.validityState = 'expired'
    voucher.validityLabel = 'Expired'
  } else if (isNotStarted) {
    voucher.validityState = 'scheduled'
    voucher.validityLabel = 'Scheduled'
  } else if ((Number(voucher.stock) || 0) <= 0) {
    voucher.validityState = 'out_of_stock'
    voucher.validityLabel = 'Out of Stock'
  } else {
    voucher.validityState = 'valid'
    voucher.validityLabel = 'Active'
  }

  return voucher
}

// 1. [ GET ] /admin/vouchers - Danh sách Mã giảm giá (Phân trang 10-15 + Tìm kiếm + Lọc trạng thái + Đếm lượt dùng)
export const index = async (req: Request, res: Response) => {
  try {
    const keyword = ((req.query.keyword as string) || '').trim()
    const statusFilter = ((req.query.status as string) || 'all').trim()

    const rawLimit = parseInt((req.query.limit as string) || '10', 10)
    const limitItems = [10, 15, 25, 50].includes(rawLimit) ? rawLimit : 10

    const rawPage = parseInt((req.query.page as string) || '1', 10)
    const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

    const whereCondition: any = {}
    if (statusFilter === 'active') whereCondition.status = 1
    else if (statusFilter === 'inactive') whereCondition.status = 0

    if (keyword) {
      whereCondition[Op.or] = [
        { code: { [Op.like]: `%${keyword}%` } },
        { title: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await Voucher.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const vouchersRaw: any[] = await Voucher.findAll({
      where: whereCondition,
      order: [['createdAt', 'DESC']],
      limit: limitItems,
      offset
    })

    const vouchers = await Promise.all(
      vouchersRaw.map(async (item: any) => {
        const v = enrichVoucherMeta(item.toJSON())
        v.usedOrdersCount = await Order.count({
          where: { voucherCode: v.code, deleted: false }
        })
        return v
      })
    )

    res.render('admin/pages/vouchers/index.pug', {
      titlePage: 'Vouchers Management',
      vouchers,
      keyword,
      statusFilter,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Vouchers Index Error:', error)
    res.render('admin/pages/vouchers/index.pug', {
      titlePage: 'Vouchers Management',
      vouchers: [],
      keyword: '',
      statusFilter: 'all',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/vouchers/detail/:id - Trang chi tiết Voucher & danh sách Đơn hàng đã áp dụng mã
export const detail = async (req: Request, res: Response) => {
  try {
    const voucherRaw: any = await Voucher.findByPk(req.params.id as string)
    if (!voucherRaw) return res.redirect('/admin/vouchers')

    const voucher = enrichVoucherMeta(voucherRaw.toJSON())

    const appliedOrdersRaw: any[] = await Order.findAll({
      where: { voucherCode: voucher.code, deleted: false },
      order: [['createdAt', 'DESC']]
    })
    const appliedOrders = appliedOrdersRaw.map((o: any) => o.toJSON())

    res.render('admin/pages/vouchers/detail.pug', {
      titlePage: `Voucher Detail: ${voucher.code}`,
      voucher,
      appliedOrders
    })
  } catch (error) {
    console.error('Voucher Detail Error:', error)
    res.redirect('/admin/vouchers')
  }
}

// 3. [ GET ] /admin/vouchers/create - Giao diện tạo mới Voucher
export const createPage = (req: Request, res: Response) => {
  const suggestedCode = `SALE${generateRandomString(3).toUpperCase()}`
  res.render('admin/pages/vouchers/create.pug', {
    titlePage: 'Create New Voucher',
    suggestedCode
  })
}

// [ POST ] /admin/vouchers/create - Lưu Voucher mới
export const createPost = async (req: Request, res: Response) => {
  try {
    const code = (req.body.code || '').trim().toUpperCase()
    const title = (req.body.title || '').trim()

    if (!code || !title) {
      return res.json({ code: 400, message: 'Voucher code and title are required!' })
    }

    const existing = await Voucher.findOne({ where: { code } })
    if (existing) {
      return res.json({ code: 400, message: `Voucher code "${code}" already exists!` })
    }

    const discountType = req.body.discountType === 'percent' ? 'percent' : 'fixed'
    const discountValue = Number(req.body.discountValue) || 0
    if (discountValue <= 0) {
      return res.json({ code: 400, message: 'Discount value must be greater than 0!' })
    }
    if (discountType === 'percent' && discountValue > 100) {
      return res.json({ code: 400, message: 'Percentage discount cannot exceed 100%!' })
    }

    await Voucher.create({
      code,
      title,
      discountType,
      discountValue,
      maxDiscount:
        discountType === 'percent' && req.body.maxDiscount
          ? Number(req.body.maxDiscount)
          : null,
      minOrderValue: Number(req.body.minOrderValue) || 0,
      stock: Number(req.body.stock) || 0,
      startDate: req.body.startDate ? new Date(req.body.startDate) : null,
      endDate: req.body.endDate ? new Date(req.body.endDate) : null,
      status: req.body.status === 'inactive' || req.body.status === '0' ? 0 : 1
    })

    res.json({
      code: 200,
      message: `Created voucher "${code}" successfully!`,
      redirectUrl: '/admin/vouchers'
    })
  } catch (error) {
    console.error('Create Voucher Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while creating voucher.' })
  }
}

// 4. [ GET ] /admin/vouchers/edit/:id - Giao diện chỉnh sửa Voucher
export const editPage = async (req: Request, res: Response) => {
  try {
    const voucherRaw: any = await Voucher.findByPk(req.params.id as string)
    if (!voucherRaw) return res.redirect('/admin/vouchers')

    res.render('admin/pages/vouchers/edit.pug', {
      titlePage: `Edit Voucher: ${voucherRaw.code}`,
      voucher: voucherRaw.toJSON()
    })
  } catch (error) {
    console.error('Edit Voucher Page Error:', error)
    res.redirect('/admin/vouchers')
  }
}

// [ PATCH ] /admin/vouchers/edit/:id - Cập nhật Voucher
export const editPatch = async (req: Request, res: Response) => {
  try {
    const voucher: any = await Voucher.findByPk(req.params.id as string)
    if (!voucher) return res.json({ code: 404, message: 'Voucher not found!' })

    const code = (req.body.code || '').trim().toUpperCase()
    const title = (req.body.title || '').trim()
    if (!code || !title) {
      return res.json({ code: 400, message: 'Voucher code and title are required!' })
    }

    const duplicateCode = await Voucher.findOne({
      where: { code, id: { [Op.ne]: voucher.id } }
    })
    if (duplicateCode) {
      return res.json({ code: 400, message: `Voucher code "${code}" is already used by another voucher!` })
    }

    const discountType = req.body.discountType === 'percent' ? 'percent' : 'fixed'
    const discountValue = Number(req.body.discountValue) || 0
    if (discountValue <= 0) {
      return res.json({ code: 400, message: 'Discount value must be greater than 0!' })
    }
    if (discountType === 'percent' && discountValue > 100) {
      return res.json({ code: 400, message: 'Percentage discount cannot exceed 100%!' })
    }

    await voucher.update({
      code,
      title,
      discountType,
      discountValue,
      maxDiscount:
        discountType === 'percent' && req.body.maxDiscount
          ? Number(req.body.maxDiscount)
          : null,
      minOrderValue: Number(req.body.minOrderValue) || 0,
      stock: Number(req.body.stock) || 0,
      startDate: req.body.startDate ? new Date(req.body.startDate) : null,
      endDate: req.body.endDate ? new Date(req.body.endDate) : null,
      status: req.body.status === 'inactive' || req.body.status === '0' ? 0 : 1
    })

    res.json({
      code: 200,
      message: `Updated voucher "${code}" successfully!`,
      redirectUrl: '/admin/vouchers'
    })
  } catch (error) {
    console.error('Update Voucher Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while updating voucher.' })
  }
}

// 5. [ DELETE ] /admin/vouchers/delete/:id - Xóa 1 Voucher
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const voucher: any = await Voucher.findByPk(req.params.id as string)
    if (!voucher) return res.json({ code: 404, message: 'Voucher not found!' })

    const code = voucher.code
    await voucher.destroy()
    res.json({ code: 200, message: `Deleted voucher "${code}".` })
  } catch (error) {
    console.error('Delete Voucher Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete voucher.' })
  }
}

// 6. [ POST ] /admin/vouchers/duplicate/:id - Sao chép 1 Voucher
export const duplicateItem = async (req: Request, res: Response) => {
  try {
    const sourceRaw: any = await Voucher.findByPk(req.params.id as string)
    if (!sourceRaw) return res.json({ code: 404, message: 'Source voucher not found!' })

    const src = sourceRaw.toJSON()
    const suffix = generateRandomString(2).toUpperCase()

    await Voucher.create({
      code: `${src.code}_${suffix}`,
      title: `${src.title} (Copy)`,
      discountType: src.discountType,
      discountValue: src.discountValue,
      maxDiscount: src.maxDiscount,
      minOrderValue: src.minOrderValue,
      stock: src.stock,
      startDate: src.startDate,
      endDate: src.endDate,
      status: 0 // Mặc định Inactive để Admin kiểm tra trước khi kích hoạt
    })

    res.json({ code: 200, message: `Duplicated voucher "${src.code}" successfully!` })
  } catch (error) {
    console.error('Duplicate Voucher Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to duplicate voucher.' })
  }
}

// 7. [ PATCH ] /admin/vouchers/change-multi - Xóa nhiều / Sao chép nhiều / Đổi trạng thái nhiều
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one voucher.' })
    }

    const numericIds = ids.map(Number).filter((n) => !isNaN(n))

    switch (type) {
      case 'delete-all': {
        await Voucher.destroy({ where: { id: { [Op.in]: numericIds } } })
        return res.json({ code: 200, message: `Deleted ${numericIds.length} selected vouchers.` })
      }

      case 'duplicate-all': {
        const sources: any[] = await Voucher.findAll({
          where: { id: { [Op.in]: numericIds } }
        })
        const clonesPayload = sources.map((item: any) => {
          const src = item.toJSON()
          const suffix = generateRandomString(2).toUpperCase()
          return {
            code: `${src.code}_${suffix}`,
            title: `${src.title} (Copy)`,
            discountType: src.discountType,
            discountValue: src.discountValue,
            maxDiscount: src.maxDiscount,
            minOrderValue: src.minOrderValue,
            stock: src.stock,
            startDate: src.startDate,
            endDate: src.endDate,
            status: 0
          }
        })
        await Voucher.bulkCreate(clonesPayload)
        return res.json({
          code: 200,
          message: `Duplicated ${clonesPayload.length} selected vouchers.`
        })
      }

      case 'active': {
        await Voucher.update({ status: 1 }, { where: { id: { [Op.in]: numericIds } } })
        return res.json({
          code: 200,
          message: `Activated ${numericIds.length} selected vouchers.`
        })
      }

      case 'inactive': {
        await Voucher.update({ status: 0 }, { where: { id: { [Op.in]: numericIds } } })
        return res.json({
          code: 200,
          message: `Deactivated ${numericIds.length} selected vouchers.`
        })
      }

      default:
        return res.json({ code: 400, message: 'Unsupported bulk action!' })
    }
  } catch (error) {
    console.error('Change Multi Vouchers Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 8. [ GET ] /admin/vouchers/export - Xuất Excel, JSON, XML qua helpers/importExport.ts
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()

    const whereCondition: any = {}
    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const vouchersRaw: any[] = await Voucher.findAll({
      where: whereCondition,
      order: [['createdAt', 'DESC']]
    })

    const rows = vouchersRaw.map((item: any) => {
      const v = item.toJSON()
      return {
        code: v.code || '',
        title: v.title || '',
        discountType: v.discountType || 'fixed',
        discountValue: v.discountValue || 0,
        maxDiscount: v.maxDiscount ?? '',
        minOrderValue: v.minOrderValue || 0,
        stock: v.stock || 0,
        startDate: v.startDate ? new Date(v.startDate).toISOString().slice(0, 10) : '',
        endDate: v.endDate ? new Date(v.endDate).toISOString().slice(0, 10) : '',
        status: Number(v.status) === 1 ? 'active' : 'inactive'
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'vouchers-export',
      sheetName: 'Vouchers',
      xmlRootTag: 'vouchers',
      xmlItemTag: 'voucher'
    })
  } catch (error) {
    console.error('Export Vouchers Error:', error)
    res.status(500).send('Export failed.')
  }
}

// 9. [ POST ] /admin/vouchers/import - Nhập Excel, JSON, XML qua helpers/importExport.ts
export const importData = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, message: 'Please select a valid .xlsx, .json, or .xml file.' })
    }

    const rawRecords = await parseImportFile(req.file, 'vouchers', 'voucher')
    if (!rawRecords.length) {
      return res.json({ code: 400, message: 'Uploaded file contains no voucher records.' })
    }

    const validVouchers = rawRecords
      .filter((r) => r && r.title)
      .map((r) => {
        const suffix = generateRandomString(2).toUpperCase()
        const rawCode = r.code ? String(r.code).trim().toUpperCase() : `VOUCHER`
        const discountType = r.discountType === 'percent' ? 'percent' : 'fixed'
        return {
          code: `${rawCode}_${suffix}`,
          title: String(r.title).trim(),
          discountType,
          discountValue: Number(r.discountValue) || 10,
          maxDiscount:
            discountType === 'percent' && r.maxDiscount !== '' && r.maxDiscount !== undefined
              ? Number(r.maxDiscount)
              : null,
          minOrderValue: Number(r.minOrderValue) || 0,
          stock: Number(r.stock) || 10,
          startDate: r.startDate ? new Date(r.startDate) : null,
          endDate: r.endDate ? new Date(r.endDate) : null,
          status: r.status === 'inactive' || Number(r.status) === 0 ? 0 : 1
        }
      })

    await Voucher.bulkCreate(validVouchers)

    res.json({
      code: 200,
      message: `Successfully imported ${validVouchers.length} vouchers!`
    })
  } catch (error: any) {
    if (error.message === 'UNSUPPORTED_FORMAT') {
      return res.json({
        code: 400,
        message: 'Unsupported file format! Only .xlsx, .json, and .xml are accepted.'
      })
    }
    console.error('Import Vouchers Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to parse or import file.' })
  }
}