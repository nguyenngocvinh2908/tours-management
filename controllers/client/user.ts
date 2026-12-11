import { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import User from '../../models/user'
import * as generate from '../../helpers/generate'
import { Op } from 'sequelize'
import sequelize from '../../config/database'
import Order from '../../models/order'
import OrderItem from '../../models/order-item'
import Tour from '../../models/tour'
import { getFirstImage } from '../../helpers/handleImageTour'

// [ GET ] /user/register
export const register = async (req: Request, res: Response): Promise<void> => {
  res.render('client/pages/user/register.pug', {
    titlePage: 'Sign Up'
  })
}

// [ POST ] /user/register
export const registerPost = async (req: Request, res: Response): Promise<void> => {
  try {
    const { fullName, email, password, phone } = req.body

    // 0. Validate Phía Server
    if(!fullName || !fullName.trim()) {
      res.json({ code: 400, message: 'Please enter your full name!'})
      return
    }

    if (!email || !email.trim()) {
      res.json({ code: 400, message: 'Please enter your email!' })
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email.trim())) {
      res.json({ code: 400, message: 'Invalid email format!' })
      return
    }

    if (!password) {
      res.json({ code: 400, message: 'Please enter your password!' })
      return
    }

    if (password.length < 6) {
      res.json({ code: 400, message: 'The password must be at least 6 characters long!' })
      return
    }

    // 1. Kiểm Tra Xem Email Tồn Tại Hay Chưa
    const exitsEmail = await User.findOne({
      where: { email: email, deleted: false }
    })

    if(exitsEmail) {
      res.json({ code: 400, message: 'This email is already in use!'})
      return
    }

    // 2. Băm Password Bằng bcrybt
    const salt = await bcrypt.genSalt(10)
    const hashedPassword = await bcrypt.hash(password, salt)

    // 3. Tạo Token
    const tokenUser = generate.generateRandomString(30)

    // 4. Luu User Vao Databasezz

    await User.create({
      fullName: fullName,
      email: email,
      password: hashedPassword,
      phone: phone || null,
      tokenUser: tokenUser,
      status: 'active',
      role: 'client'
    })

    // 5. Luu Token Vao Cookie Trong 30 Ngay
    res.cookie('tokenUser', tokenUser, {
      expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      httpOnly: true
    })

    res.json({ code: 200, message: 'Account registration successful!', redirectUrl: '/user/login' })
  } catch {
    res.json({ code: 500, message: 'Lỗi hệ thống, vui lòng thử lại sau!' })
    return
  }
}

// [GET] /user/login
export const login = async (req: Request, res: Response): Promise<void> => {
  res.render('client/pages/user/login.pug', {
    titlePage: 'Sign In',
  })
}


// [ POST ] /user/login
export const loginPost = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body

    // 0. Validate Phia Server
    if(!email || !email.trim()) {
      res.json({ code: 400, message: 'Please enter your email!'})
      return
    }
    if (!password) {
      res.json({ code: 400, message: 'Vui lòng nhập mật khẩu!' })
      return
    }

    // 1.Check Email And Password
    const user: any = await User.findOne({ where: { email: email.trim(), deleted: false }})
    if(!user) {
      res.json({ code: 400, message: 'Incorrect email or password!'})
      return
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)
    if(!isPasswordValid) {
      res.json({ code: 400, message: 'Incorrect email or password!'})
      return
    }

    // 2. Kiem Tra Trang Thai Tai Khoan
    if(user.status !== 'active') {
      res.json({ code: 400, message: 'Your account has been locked!' })
      return
    }

    // 3. luu Cookie
    res.cookie('tokenUser', user.tokenUser, {
      expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      httpOnly: true
    })

    res.json({ code: 200, message: 'Sign in uccessful!', redirectUrl: '/tours'})

  } catch {
    res.json({ code: 500, message: 'System error, please try again later!'})
  }
}

// [ GET ] /user/logout
export const logout = async (req: Request, res: Response): Promise<void> => {
  res.clearCookie("tokenUser")
  res.redirect("/")
}

// [ GET ] /user/profile
export const profile = async (req: Request, res: Response) => {
  res.render('client/pages/user/profile', {
    titlePage: 'Profile',
    currentPath: '/user/profile'
  })
}

// [ POST ] /user/profile
export const profilePost = async (req: Request, res: Response) => {
  try {
    const userId = res.locals.user.id
    const { fullName, phone, avatar } = req.body

    if (!fullName || fullName.trim() === '') {
      return res.status(400).json({
        status: 'error',
        message: 'Full name cannot be left blank!'
      })
    }

    const updateData: any = {
      fullName: fullName.trim(),
      phone: phone ? phone.trim() : null
    }

    if (avatar) {
      updateData.avatar = avatar
    }

    await User.update(updateData, {
      where: { id: userId }
    })

    return res.status(200).json({
      status: 'success',
      message: 'Profile updated successfully!',
      data: updateData
    })
  } catch (error) {
    console.error('Update Profile Error:', error)
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred; please try again!'
    })
  }
}

// [ POST ] /user/change-password
export const changePasswordPost = async (req: Request, res: Response) => {
  try {
    const userId = res.locals.user.id
    const { currentPassword, newPassword, confirmPassword } = req.body

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'Please enter the complete password information!'
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        status: 'error',
        message: 'The new password must be at least 6 characters long!'
      })
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'The new password confirmation does not match!'
      })
    }

    const user: any = await User.findOne({
      where: { id: userId, deleted: false }
    })

    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Login session expired!'
      })
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password)
    if (!isMatch) {
      return res.status(400).json({
        status: 'error',
        message: 'The current password is incorrect!'
      })
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)
    await User.update(
      { password: hashedPassword },
      { where: { id: userId } }
    )

    return res.status(200).json({
      status: 'success',
      message: 'Password changed successfully!'
    })
  } catch (error) {
    console.error('Change Password Error:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Password change failed please try again!'
    })
  }
}

// [ GET ] /user/orders - Danh sách đơn hàng có Lọc trạng thái + Tìm kiếm mã đơn + Phân trang (5 đơn/trang)
export const orders = async (req: Request, res: Response) => {
  // Lấy tham số lọc từ URL ngay đầu hàm
  const statusFilter = ((req.query.status as string) || 'all').trim()
  const keyword = ((req.query.keyword as string) || '').trim()
  const limitItems = 1 // Số lượng đơn hàng hiển thị trên mỗi trang
  const rawPage = parseInt((req.query.page as string) || '1', 10)
  const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

  try {
    const currentUser = res.locals.user

    // 1. Điều kiện lọc cơ bản theo userId của tài khoản đang đăng nhập
    const whereCondition: any = {
      deleted: false,
      userId: currentUser.id
    }

    // 2. Lọc theo trạng thái từ thanh tabs (?status=initial | confirmed | cancelled)
    if (statusFilter !== 'all') {
      whereCondition.status = statusFilter
    }

    // 3. Tìm kiếm theo mã đơn hàng (hỗ trợ nhập có hoặc không có dấu # phía trước)
    if (keyword) {
      const cleanKeyword = keyword.replace(/^#/, '')
      whereCondition.code = {
        [Op.like]: `%${cleanKeyword}%`
      }
    }

    // 4. Đếm tổng số đơn thỏa điều kiện trước để tính tổng số trang & offset chuẩn xác
    const totalOrders = await Order.count({
      where: whereCondition
    })

    const totalPages = Math.max(1, Math.ceil(totalOrders / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    // 5. Truy vấn danh sách đơn hàng theo trang kèm chi tiết OrderItem và Tour
    const ordersRaw: any[] = await Order.findAll({
      where: whereCondition,
      include: [
        {
          model: OrderItem,
          as: 'items', // Khớp alias trong models/order.ts
          include: [
            {
              model: Tour,
              as: 'tour', // Khớp alias trong models/order-item.ts
              attributes: ['id', 'title', 'slug', 'code', 'images']
            }
          ]
        }
      ],
      order: [['createdAt', 'DESC']],
      limit: limitItems,
      offset: offset
    })

    // 6. Chuẩn hóa ảnh đại diện và ngày đặt tour
    const formattedOrders = ordersRaw.map((orderInstance: any) => {
      const order = orderInstance.toJSON()

      if (order.items && Array.isArray(order.items)) {
        order.items = order.items.map((item: any) => {
          if (item.tour) {
            item.tour.thumbnail = getFirstImage(item.tour.images)
          }
          return item
        })
      }

      const createdDateFormatted = order.createdAt
        ? new Date(order.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })
        : ''

      return {
        ...order,
        createdDateFormatted
      }
    })

    res.render('client/pages/user/orders.pug', {
      titlePage: 'My Bookings & Orders',
      orders: formattedOrders,
      statusFilter,
      keyword,
      pagination: {
        currentPage: safePage,
        totalPages,
        totalOrders,
        limitItems
      }
    })
  } catch (error) {
    console.error('User Orders Page Error:', error)
    res.render('client/pages/user/orders.pug', {
      titlePage: 'My Bookings & Orders',
      orders: [],
      statusFilter,
      keyword,
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalOrders: 0,
        limitItems
      }
    })
  }
}

// [ POST ] /user/orders/cancel/:orderCode - Hủy đơn hàng theo userId
export const cancelOrder = async (req: Request, res: Response) => {
  const transaction = await sequelize.transaction()
  try {
    const { orderCode } = req.params
    const currentUser = res.locals.user

    const order: any = await Order.findOne({
      where: {
        code: orderCode,
        userId: currentUser.id,
        deleted: false
      },
      transaction
    })

    if (!order) {
      await transaction.rollback()
      return res.json({ code: 404, message: 'Order not found or access denied!' })
    }

    if (order.status !== 'initial' || order.paymentStatus === 'paid') {
      await transaction.rollback()
      return res.json({
        code: 400,
        message: 'This booking can no longer be cancelled online. Please contact support.'
      })
    }

    await order.update({ status: 'cancelled' }, { transaction })

    const orderItems: any[] = await OrderItem.findAll({
      where: { orderId: order.id },
      transaction
    })
    for (const item of orderItems) {
      await Tour.increment('stock', {
        by: item.quantity,
        where: { id: item.tourId },
        transaction
      })
    }

    await transaction.commit()
    res.json({
      code: 200,
      message: `Booking #${orderCode} has been cancelled.`
    })
  } catch (error) {
    await transaction.rollback()
    console.error('Cancel Order Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while cancelling booking.' })
  }
}
