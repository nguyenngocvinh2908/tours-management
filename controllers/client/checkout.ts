import { Request, Response } from 'express'
import CartItem from '../../models/cart-item'
import Tour from '../../models/tour'
import Order from '../../models/order'
import { formatCartData } from '../../helpers/formatCartData'
import { formatVoucherData } from '../../helpers/formatVoucherData'
import { BANK_CONFIG } from '../../config/bank'
import OrderItem from '../../models/order-item'
import sequelize from '../../config/database'
import Voucher from '../../models/voucher'

// [ GET ] "/checkout"
export const index = async (req: Request, res: Response) => {
  try {
    const cartId = req.cookies?.cart_id
    const appliedVoucherCode = req.cookies?.voucher_code

    if(!cartId) {
      res.redirect('/cart')
      return
    }

    // 1. Lấy Danh Sách Tour Trong Giỏ
    const cartItems: any = await CartItem.findAll({
      where: {
        cartId: cartId,
        deleted: false
      },
      include: [
        {
          model: Tour,
          attributes: ['id', 'title', 'slug', 'code', 'images', 'price', 'discount', 'stock']
        }
      ],
    })

    if (!cartItems || cartItems.length === 0) {
      res.redirect('/cart')
      return
    }

    // 2. Sử dụng Helper formatCartData để tính totalPrice và danh sách tour
    const { items, totalQuantity, totalPrice } = formatCartData(cartItems)

    // 3. Kiểm tra lại điều kiện hợp lệ của Voucher từ Cookie
    const { validVoucherCode, discountAmount, finalTotal } = await formatVoucherData(res, items, appliedVoucherCode, totalPrice)

    res.render('client/pages/checkouts/index.pug', {
      titlePage: 'Checkout & Payment',
      cart: {
        items: items,
        totalQuantity: totalQuantity,
        subtotal: totalPrice
      },
      voucherCode: validVoucherCode,
      discountAmount: discountAmount,
      finalTotal: finalTotal
    })

  } catch(error) {
    console.error(error)
    res.redirect('/cart')
  }
}

// [ POST ] "/order"
export const orderPost = async (req: Request, res: Response) => {
  try {
    const { fullName, phone, email, address, note, paymentMethod } = req.body
    const cartId = req.cookies?.cart_id
    const appliedVoucherCode = req.cookies?.voucher_code

    if(!fullName || !phone || !email || !address) {
      res.json({ code: 400, message: 'Please enter all required information!'})
      return
    }

    // 1. Lấy lại giỏ hàng từ DB để tính toán lại
    const cartItems: any = await CartItem.findAll({
      where: {
        cartId: cartId,
        deleted: false
      },
      include: [
        {
          model: Tour
        }
      ]
    })

    if(cartItems.length === 0) {
      res.json({ code: 400, message: 'Cart Empty!'})
      return
    }
    const { items, totalPrice } = formatCartData(cartItems)
    const { discountAmount, finalTotal} = await formatVoucherData(res, items, appliedVoucherCode, totalPrice)
    // 2. Tạo Mã Code Order
    const orderCode = `ODR${Date.now()}${Math.floor(Math.random() * 1000)}`

    // Tính Thời Gian 5p Cho Đơn Hàng Bank
    let expireAt = null
    if(paymentMethod == 'bank_transfer') expireAt = new Date(Date.now() + 1 * 60 * 1000)

    // 2.1 Tạo 1 transaction
    const transaction = await sequelize.transaction()
    try {
      // 3. Tạo Đơn Hàng
      const order: any = await Order.create({
        code: orderCode,
        userId: res.locals.user ? res.locals.user.id : null, // Gắn với ID tài khoản đang đăng nhập
        fullName: fullName, // Khách nhập tự do họ tên người đi tour
        phone,              // Khách nhập tự do số điện thoại liên hệ
        email,              // Khách nhập tự do email nhận vé
        address,
        note,
        paymentMethod: paymentMethod || 'cash',
        paymentStatus: 'unpaid',
        expireAt: expireAt,
        status: 'initial',
        discountAmount,
        totalPrice: finalTotal,
        voucherCode: appliedVoucherCode || null
      }, {
        transaction
      })
      
      // 4. Tạo Chi Tiêt Đơn Hàng (OrderItem)
      const orderItemsData = items.map((item: any) => {
        return {
          orderId: order.id,
          tourId: item.tour.id,
          quantity: item.quantity,
          price: item.tour.price,
          discount: item.tour.discount || 0,
          totalPrice: item.totalPrice,
          timeStart: new Date()
        }
      })
      await OrderItem.bulkCreate(orderItemsData, { transaction })

      // 5. Cap Nhat Ton Kho, Voucher Va Huy Don Hang
      for(const item of items) {
        await Tour.decrement('stock', { by: item?.quantity, where: { id: item?.tour.id }, transaction})
      }
      await CartItem.destroy({ where: { cartId: cartId }, transaction })

      
      if(appliedVoucherCode) {
        await Voucher.decrement('stock', { by: 1, where: { code: appliedVoucherCode}, transaction})
      }
      await transaction.commit()
      if(appliedVoucherCode) res.clearCookie('voucher_code')
      res.json({
        code: 200,
        message: 'Order placed successfully!',
        orderCode: orderCode
      })

    } catch(error) {
      await transaction.rollback()
      res.status(500).json({
        code: 500,
        message: 'An error occurred while creating the order!'
      })
    }

  } catch(error) {
    res.status(500).json({ code: 500, message: 'An error occurred while creating the order!' })
  }
}

// [ GET ] "/checkout/success/:orderCode" - Hiển thị trang xác nhận / mã QR thanh toán
export const successPage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderCode } = req.params

    // Tìm đơn hàng theo mã code
    const order: any = await Order.findOne({
      where: { code: orderCode, deleted: false }
    })

    if (!order) {
      const message = encodeURIComponent('Order not found!')
      return res.redirect(`/checkout/error?message=${message}`)
    }

    // Kiểm tra ngay nếu đơn chuyển khoản đã quá hạn thanh toán (phòng trường hợp khách F5 lại trang)
    if (
      order.paymentMethod === 'bank_transfer' &&
      order.paymentStatus === 'unpaid' &&
      order.expireAt &&
      new Date(order.expireAt) < new Date()
    ) {
      // Cập nhật trạng thái đơn sang cancelled nếu chưa hủy
      if (order.status !== 'cancelled') {
        await order.update({ status: 'cancelled' })
      }
      const message = encodeURIComponent(
        `Payment time for order #${order.code} has expired. Please place your booking again.`
      )
      return res.redirect(`/checkout/error?message=${message}`)
    }

    // Tạo link ảnh QR VietQR nếu khách chọn phương thức chuyển khoản ngân hàng
    let qrCodeUrl = ''
    if (order.paymentMethod === 'bank_transfer') {
      const bankId = BANK_CONFIG.BANK_ID
      const accountNo = BANK_CONFIG.ACCOUNT_NO
      const template = BANK_CONFIG.TEMPLATE
      const amount = order.totalPrice
      const addInfo = encodeURIComponent(order.code) // Nội dung chuyển khoản là mã đơn hàng
      const accountName = encodeURIComponent(BANK_CONFIG.ACCOUNT_NAME)

      qrCodeUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${amount}&addInfo=${addInfo}&accountName=${accountName}`
    }

    // Render giao diện trạng thái đơn hàng (thư mục checkouts số nhiều theo cấu trúc của bạn)
    res.render('client/pages/checkouts/success.pug', {
      titlePage: 'Booking Successful',
      order: order,
      qrCodeUrl: qrCodeUrl,
      bankInfo: BANK_CONFIG
    })
  } catch (error) {
    console.error('Success Page Error:', error)
    res.redirect('/checkout/error')
  }
}

// [ GET ] "/checkout/error" - Trang thông báo đặt tour thất bại / hết hạn thanh toán
export const errorPage = (req: Request, res: Response): void => {
  const errorMessage = (req.query.message as string) || 'Something went wrong during checkout process.'
  res.render('client/pages/checkouts/error.pug', {
    titlePage: 'Booking Failed',
    message: errorMessage
  })
}

// [ GET ] "/checkout/check-status/:orderCode" - API polling kiểm tra trạng thái thanh toán mỗi 3 giây
export const checkOrderStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderCode } = req.params

    // QUAN TRỌNG: Bắt buộc phải có await trước Order.findOne để lấy dữ liệu thật từ MySQL
    const order: any = await Order.findOne({
      where: { code: orderCode, deleted: false },
      attributes: ['id', 'code', 'paymentStatus', 'expireAt', 'status']
    })

    if (!order) {
      res.json({ code: 404, message: 'Order Not Found!' })
      return
    }

    // Kiểm tra xem thời gian hiện tại đã vượt quá expireAt chưa
    const now = new Date()
    const isExpired = Boolean(order.expireAt && new Date(order.expireAt) < now)

    // Nếu đã hết hạn mà vẫn chưa thanh toán -> Tự động cập nhật trạng thái đơn thành 'cancelled'
    if (isExpired && order.paymentStatus === 'unpaid' && order.status !== 'cancelled') {
      await order.update({ status: 'cancelled' })
    }

    // Trả kết quả JSON về cho payment-status.js xử lý UI hoặc chuyển hướng sang /checkout/error
    res.json({
      code: 200,
      paymentStatus: order.paymentStatus, // 'unpaid' hoặc 'paid'
      isExpired: isExpired,
      status: order.status
    })
  } catch (error) {
    console.error('Check Order Status Error:', error)
    res.status(500).json({ code: 500, message: 'Server error' })
  }
}