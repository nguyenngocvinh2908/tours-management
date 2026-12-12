import { Request, Response } from 'express'
import { Op } from 'sequelize'
import bcrypt from 'bcrypt'
import User from '../../models/user'
import Role from '../../models/role'
import { ALL_PERMISSION_KEYS, parsePermissions, getFirstAccessibleAdminRoute } from '../../helpers/permissions'


// [GET] /admin/auth/login
export const loginPage = (req: Request, res: Response) => {
  res.render('admin/pages/auth/login.pug', {
    titlePage: 'Admin Sign In'
  })
}

// [POST] /admin/auth/login (Trả về JSON khớp với public/admin/js/auth.js)
export const loginPost = async (req: Request, res: Response) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')

    if (!email || !password) {
      res.status(400).json({
        code: 400,
        message: 'Please enter both email and password.'
      })
      return
    }

    const adminUser: any = await User.findOne({
      where: {
        email,
        role: { [Op.in]: ['admin', 'staff'] },
        deleted: false
      },
      include: [{ model: Role, as: 'roleInfo', required: false }]
    })

    if (!adminUser) {
      res.status(401).json({
        code: 401,
        message: 'Admin account not found or unauthorized!'
      })
      return
    }

    if (adminUser.status !== 'active') {
      res.status(403).json({
        code: 403,
        message: 'Your account has been locked. Contact Super Admin.'
      })
      return
    }

    const isPasswordValid = await bcrypt.compare(password, adminUser.password)
    if (!isPasswordValid) {
      res.status(401).json({
        code: 401,
        message: 'Incorrect password! Please try again.'
      })
      return
    }

    let permissions: string[] = []
    if (adminUser.roleInfo && !adminUser.roleInfo.deleted) {
      permissions = parsePermissions(adminUser.roleInfo.permissions)
    } else if (String(adminUser.role).toLowerCase() === 'admin') {
      permissions = [...ALL_PERMISSION_KEYS]
    }

    res.cookie('tokenAdmin', adminUser.tokenUser, {
      httpOnly: true,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    })

    const redirectUrl = getFirstAccessibleAdminRoute(permissions)

    res.json({
      code: 200,
      message: `Welcome back, ${adminUser.fullName}!`,
      redirectUrl
    })
  } catch (error) {
    console.error('Admin Login Error:', error)
    res.status(500).json({
      code: 500,
      message: 'System error occurred during authentication.'
    })
  }
}

// [GET] /admin/auth/logout
export const logout = (req: Request, res: Response) => {
  res.clearCookie('tokenAdmin', { path: '/' })
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.redirect('/admin/auth/login')
}