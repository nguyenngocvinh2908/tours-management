import { Request, Response, NextFunction } from 'express'
import { Op } from 'sequelize'
import User from '../../models/user'
import Role from '../../models/role'
import { ALL_PERMISSION_KEYS, parsePermissions, getFirstAccessibleAdminRoute} from '../../helpers/permissions'

// 1. Chặn Admin / Staff đã đăng nhập truy cập lại trang /admin/auth/login
export const checkAdminGuest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = req.cookies?.tokenAdmin
  if (!token) {
    next()
    return
  }

  try {
    const user: any = await User.findOne({
      where: {
        tokenUser: token,
        role: { [Op.in]: ['admin', 'staff'] },
        status: 'active',
        deleted: false
      }
    })

    if (user) {
      res.redirect('/admin/dashboard')
      return
    }

    res.clearCookie('tokenAdmin')
    next()
  } catch (error) {
    next()
  }
}

// 2. Xác thực phiên đăng nhập Admin & Nạp danh sách quyền RBAC
export const requireAdminAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')
  try {
    const tokenAdmin = req.cookies?.tokenAdmin
    if (!tokenAdmin) {
      res.redirect('/admin/auth/login')
      return
    }

    const userRaw: any = await User.findOne({
      where: { tokenUser: tokenAdmin, deleted: false, status: 'active' },
      include: [{ model: Role, as: 'roleInfo', required: false }]
    })

    const normalizedRole = String(userRaw?.role || '').trim().toLowerCase()

    if (!userRaw || normalizedRole === 'client') {
      res.clearCookie('tokenAdmin')
      res.redirect('/admin/auth/login')
      return
    }

    const user = userRaw.toJSON()
    delete user.password

    let permissions: string[] = []
    if (user.roleInfo && !user.roleInfo.deleted) {
      permissions = parsePermissions(user.roleInfo.permissions)
    } else if (normalizedRole === 'admin') {
      permissions = [...ALL_PERMISSION_KEYS]
    }

    res.locals.adminUser = user
    res.locals.userPermissions = permissions
    next()
  } catch (error) {
    console.error('Admin Auth Middleware Error:', error)
    res.redirect('/admin/auth/login')
  }
}

// 3. Kiểm tra quyền chi tiết theo từng route / hành động
export const requirePermission = (permissionKey: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const permissions: string[] = res.locals.userPermissions || []
    if (permissions.includes(permissionKey)) {
      return next()
    }

    const isApiRequest =
      req.xhr ||
      req.headers.accept?.includes('application/json') ||
      req.method !== 'GET'

    if (isApiRequest) {
      return res.status(403).json({
        code: 403,
        message: `Access Denied: Missing permission "${permissionKey}".`
      })
    }

    const fallbackUrl = getFirstAccessibleAdminRoute(permissions)
    if (!fallbackUrl || req.originalUrl.startsWith(fallbackUrl)) {
      return res
        .status(403)
        .send('403 Forbidden - Tài khoản của bạn chưa được cấp quyền truy cập khu vực quản trị.')
    }

    return res.redirect(fallbackUrl)
  }
}