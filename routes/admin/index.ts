import { Express } from 'express'
import { AdminAuthRouter } from './auth'
import { AdminDashboardRouter } from './dashboard'
import { AdminTourRouter } from './tour'
import { AdminCategoryRouter } from './category'
import { AdminOrderRouter } from './order'
import { AdminVoucherRouter } from './voucher'
import { AdminRoleRouter } from './role'
import { AdminUserRouter } from './user'
import { requireAdminAuth } from '../../middlewares/admin/auth'

const adminRoutes = (app: Express): void => {
  const PATH_ADMIN = '/admin'

  // Gán biến dùng chung cho toàn bộ giao diện Pug trong Admin
  app.use(PATH_ADMIN, (req, res, next) => {
    res.locals.prefixAdmin = PATH_ADMIN
    res.locals.currentPath = req.path
    next()
  })

  // Route đăng nhập / đăng xuất Admin
  app.use(`${PATH_ADMIN}/auth`, AdminAuthRouter)

  // Điều hướng /admin -> /admin/dashboard
  app.get(PATH_ADMIN, requireAdminAuth, (req, res) => {
    res.redirect(`${PATH_ADMIN}/dashboard`)
  })

  // Các route quản trị được bảo vệ bởi requireAdminAuth
  app.use(`${PATH_ADMIN}/dashboard`, requireAdminAuth, AdminDashboardRouter)

  app.use(`${PATH_ADMIN}/tours`, requireAdminAuth, AdminTourRouter)

  app.use(`${PATH_ADMIN}/categories`, requireAdminAuth, AdminCategoryRouter)

  app.use(`${PATH_ADMIN}/orders`, requireAdminAuth, AdminOrderRouter)

  app.use(`${PATH_ADMIN}/vouchers`, requireAdminAuth, AdminVoucherRouter)

  app.use(`${PATH_ADMIN}/roles`, requireAdminAuth, AdminRoleRouter)

  app.use(`${PATH_ADMIN}/users`, requireAdminAuth, AdminUserRouter)
}

export default adminRoutes