import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Order from '../../models/order'
import OrderItem from '../../models/order-item'
import Tour from '../../models/tour'
import { getFirstImage } from '../../helpers/handleImageTour'
import { sendExportResponse } from '../../helpers/importExport'

// Hàm đồng bộ tồn kho (stock) của Tour khi hủy hoặc khôi phục đơn hàng
const syncTourStockByOrderStatus = async (
  orderId: number,
  prevStatus: string,
  nextStatus: string
): Promise<void> => {
  if (prevStatus === nextStatus) return

  const items: any[] = await OrderItem.findAll({ where: { orderId }, raw: true })
  if (!items.length) return

  // Chuyển sang HỦY -> hoàn lại chỗ cho Tour
  if (prevStatus !== 'cancelled' && nextStatus === 'cancelled') {
    for (const item of items) {
      await Tour.increment({ stock: item.quantity }, { where: { id: item.tourId } })
    }
  }

  // Khôi phục từ HỦY sang trạng thái hoạt động -> trừ lại chỗ của Tour
  if (prevStatus === 'cancelled' && nextStatus !== 'cancelled') {
    for (const item of items) {
      await Tour.decrement({ stock: item.quantity }, { where: { id: item.tourId } })
    }
  }
}

// 1. [ GET ] /admin/orders - Danh sách Đơn đặt tour (Phân trang 10-15 + Tìm kiếm + Lọc trạng thái đơn & thanh toán)
export const index = async (req: Request, res: Response) => {
  try {
    const keyword = ((req.query.keyword as string) || '').trim()
    const statusFilter = ((req.query.status as string) || 'all').trim()
    const paymentFilter = ((req.query.paymentStatus as string) || 'all').trim()

    const rawLimit = parseInt((req.query.limit as string) || '10', 10)
    const limitItems = [10, 15, 25, 50].includes(rawLimit) ? rawLimit : 10

    const rawPage = parseInt((req.query.page as string) || '1', 10)
    const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

    const whereCondition: any = { deleted: false }
    if (statusFilter !== 'all') whereCondition.status = statusFilter
    if (paymentFilter !== 'all') whereCondition.paymentStatus = paymentFilter

    if (keyword) {
      whereCondition[Op.or] = [
        { code: { [Op.like]: `%${keyword}%` } },
        { fullName: { [Op.like]: `%${keyword}%` } },
        { phone: { [Op.like]: `%${keyword}%` } },
        { email: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await Order.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const ordersRaw: any[] = await Order.findAll({
      where: whereCondition,
      include: [
        {
          model: OrderItem,
          as: 'items',
          attributes: ['id', 'quantity']
        }
      ],
      order: [['createdAt', 'DESC']],
      limit: limitItems,
      offset
    })

    const orders = ordersRaw.map((item: any) => {
      const order = item.toJSON()
      const itemsList = Array.isArray(order.items) ? order.items : []
      order.totalToursCount = itemsList.length
      order.totalGuestsCount = itemsList.reduce(
        (sum: number, it: any) => sum + (Number(it.quantity) || 0),
        0
      )
      return order
    })

    res.render('admin/pages/orders/index.pug', {
      titlePage: 'Bookings & Orders Management',
      orders,
      keyword,
      statusFilter,
      paymentFilter,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Orders Index Error:', error)
    res.render('admin/pages/orders/index.pug', {
      titlePage: 'Bookings & Orders Management',
      orders: [],
      keyword: '',
      statusFilter: 'all',
      paymentFilter: 'all',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/orders/detail/:id - Trang chi tiết Đơn hàng & Danh sách Tour đã đặt
export const detail = async (req: Request, res: Response) => {
  try {
    const orderRaw: any = await Order.findOne({
      where: { id: req.params.id, deleted: false },
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [
            {
              model: Tour,
              as: 'tour',
              attributes: ['id', 'title', 'code', 'images', 'slug']
            }
          ]
        }
      ]
    })

    if (!orderRaw) return res.redirect('/admin/orders')

    const order = orderRaw.toJSON()
    let subtotalPrice = 0

    order.items = (order.items || []).map((it: any) => {
      subtotalPrice += Number(it.totalPrice) || 0
      if (it.tour) {
        it.tour.thumbnail = getFirstImage(it.tour.images)
      }
      return it
    })

    order.subtotalPrice = subtotalPrice

    res.render('admin/pages/orders/detail.pug', {
      titlePage: `Booking Detail #${order.code}`,
      order
    })
  } catch (error) {
    console.error('Order Detail Error:', error)
    res.redirect('/admin/orders')
  }
}

// 3. [ GET ] /admin/orders/edit/:id - Giao diện chỉnh sửa & duyệt Đơn hàng
export const editPage = async (req: Request, res: Response) => {
  try {
    const orderRaw: any = await Order.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!orderRaw) return res.redirect('/admin/orders')

    res.render('admin/pages/orders/edit.pug', {
      titlePage: `Edit Booking #${orderRaw.code}`,
      order: orderRaw.toJSON()
    })
  } catch (error) {
    console.error('Edit Order Page Error:', error)
    res.redirect('/admin/orders')
  }
}

// [ PATCH ] /admin/orders/edit/:id - Lưu cập nhật Đơn hàng
export const editPatch = async (req: Request, res: Response) => {
  try {
    const order: any = await Order.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!order) return res.json({ code: 404, message: 'Booking order not found!' })

    const fullName = (req.body.fullName || '').trim()
    const phone = (req.body.phone || '').trim()
    if (!fullName || !phone) {
      return res.json({ code: 400, message: 'Customer name and phone number are required!' })
    }

    const allowedStatus = ['initial', 'confirmed', 'cancelled']
    const nextStatus = allowedStatus.includes(req.body.status) ? req.body.status : order.status
    const nextPaymentStatus = req.body.paymentStatus === 'paid' ? 'paid' : 'unpaid'

    await syncTourStockByOrderStatus(order.id, order.status, nextStatus)

    await order.update({
      fullName,
      phone,
      email: (req.body.email || '').trim(),
      address: (req.body.address || '').trim(),
      paymentMethod: (req.body.paymentMethod || order.paymentMethod).trim(),
      paymentStatus: nextPaymentStatus,
      status: nextStatus,
      note: (req.body.note || '').trim()
    })

    res.json({
      code: 200,
      message: `Updated booking #${order.code} successfully!`,
      redirectUrl: `/admin/orders/detail/${order.id}`
    })
  } catch (error) {
    console.error('Update Order Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while updating booking.' })
  }
}

// 4. [ PATCH ] /admin/orders/change-status/:id - Duyệt nhanh trạng thái đơn hoặc xác nhận thanh toán
export const changeStatus = async (req: Request, res: Response) => {
  try {
    const order: any = await Order.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!order) return res.json({ code: 404, message: 'Order not found!' })

    const { status, paymentStatus } = req.body
    const updates: any = {}

    if (status && ['initial', 'confirmed', 'cancelled'].includes(status)) {
      await syncTourStockByOrderStatus(order.id, order.status, status)
      updates.status = status
    }

    if (paymentStatus && ['paid', 'unpaid'].includes(paymentStatus)) {
      updates.paymentStatus = paymentStatus
    }

    await order.update(updates)
    res.json({ code: 200, message: `Updated booking #${order.code} successfully!` })
  } catch (error) {
    console.error('Quick Change Order Status Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to update order status.' })
  }
}

// 5. [ DELETE ] /admin/orders/delete/:id - Xóa mềm 1 đơn hàng
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const order: any = await Order.findOne({
      where: { id: req.params.id, deleted: false }
    })
    if (!order) return res.json({ code: 404, message: 'Order not found!' })

    await order.update({ deleted: true, deletedAt: new Date() })
    res.json({ code: 200, message: `Deleted booking #${order.code}.` })
  } catch (error) {
    console.error('Delete Order Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete booking.' })
  }
}

// 6. [ PATCH ] /admin/orders/change-multi - Duyệt / Hủy / Xác nhận thanh toán / Xóa hàng loạt
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one booking order.' })
    }

    const numericIds = ids.map(Number).filter((n) => !isNaN(n))

    switch (type) {
      case 'delete-all': {
        await Order.update(
          { deleted: true, deletedAt: new Date() },
          { where: { id: { [Op.in]: numericIds } } }
        )
        return res.json({ code: 200, message: `Deleted ${numericIds.length} selected bookings.` })
      }

      case 'confirmed':
      case 'cancelled':
      case 'initial': {
        const orders: any[] = await Order.findAll({
          where: { id: { [Op.in]: numericIds }, deleted: false }
        })
        for (const ord of orders) {
          await syncTourStockByOrderStatus(ord.id, ord.status, type)
          await ord.update({ status: type })
        }
        return res.json({
          code: 200,
          message: `Updated status to "${type}" for ${orders.length} bookings.`
        })
      }

      case 'paid':
      case 'unpaid': {
        await Order.update(
          { paymentStatus: type },
          { where: { id: { [Op.in]: numericIds } } }
        )
        return res.json({
          code: 200,
          message: `Marked ${numericIds.length} bookings as "${type}".`
        })
      }

      default:
        return res.json({ code: 400, message: 'Unsupported bulk action!' })
    }
  } catch (error) {
    console.error('Change Multi Orders Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 7. [ GET ] /admin/orders/export - Xuất danh sách Đơn hàng ra Excel / JSON / XML
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()

    const whereCondition: any = { deleted: false }
    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const ordersRaw: any[] = await Order.findAll({
      where: whereCondition,
      order: [['createdAt', 'DESC']]
    })

    const rows = ordersRaw.map((item: any) => {
      const o = item.toJSON()
      return {
        code: o.code || '',
        fullName: o.fullName || '',
        phone: o.phone || '',
        email: o.email || '',
        address: o.address || '',
        paymentMethod: o.paymentMethod || 'cash',
        paymentStatus: o.paymentStatus || 'unpaid',
        voucherCode: o.voucherCode || '',
        discountAmount: o.discountAmount || 0,
        totalPrice: o.totalPrice || 0,
        status: o.status || 'initial',
        note: o.note || '',
        createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : ''
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'orders-export',
      sheetName: 'Bookings',
      xmlRootTag: 'orders',
      xmlItemTag: 'order'
    })
  } catch (error) {
    console.error('Export Orders Error:', error)
    res.status(500).send('Export failed.')
  }
}