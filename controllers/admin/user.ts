import { Request, Response } from 'express'
import { Op } from 'sequelize'
import bcrypt from 'bcrypt'
import User from '../../models/user'
import Role from '../../models/role'
import Order from '../../models/order'
import { generateRandomString } from '../../helpers/generate'
import { sendExportResponse, parseImportFile } from '../../helpers/importExport'

// 1. [ GET ] /admin/users - Danh sách Người dùng & Tài khoản Quản trị
export const index = async (req: Request, res: Response) => {
  try {
    const keyword = ((req.query.keyword as string) || '').trim()
    const statusFilter = ((req.query.status as string) || 'all').trim()
    const roleFilter = ((req.query.role as string) || 'all').trim()

    const rawLimit = parseInt((req.query.limit as string) || '10', 10)
    const limitItems = [10, 15, 25, 50].includes(rawLimit) ? rawLimit : 10
    const rawPage = parseInt((req.query.page as string) || '1', 10)
    const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

    const whereCondition: any = { deleted: false }
    if (statusFilter !== 'all') whereCondition.status = statusFilter
    if (roleFilter !== 'all') whereCondition.role = roleFilter

    if (keyword) {
      whereCondition[Op.or] = [
        { fullName: { [Op.like]: `%${keyword}%` } },
        { email: { [Op.like]: `%${keyword}%` } },
        { phone: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await User.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const usersRaw: any[] = await User.findAll({
      where: whereCondition,
      include: [{ model: Role, as: 'roleInfo', attributes: ['id', 'title'], required: false }],
      order: [['createdAt', 'DESC']],
      limit: limitItems,
      offset
    })

    const users = await Promise.all(
      usersRaw.map(async (item: any) => {
        const u = item.toJSON()
        delete u.password
        u.ordersCount = await Order.count({ where: { userId: u.id, deleted: false } })
        return u
      })
    )

    res.render('admin/pages/users/index.pug', {
      titlePage: 'Users & Accounts Management',
      users,
      keyword,
      statusFilter,
      roleFilter,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Users Index Error:', error)
    res.render('admin/pages/users/index.pug', {
      titlePage: 'Users & Accounts Management',
      users: [],
      keyword: '',
      statusFilter: 'all',
      roleFilter: 'all',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/users/detail/:id - Chi tiết tài khoản & Lịch sử đơn đặt tour
export const detail = async (req: Request, res: Response) => {
  try {
    const userRaw: any = await User.findOne({
      where: { id: req.params.id, deleted: false },
      include: [{ model: Role, as: 'roleInfo', required: false }]
    })
    if (!userRaw) return res.redirect('/admin/users')

    const user = userRaw.toJSON()
    delete user.password

    const ordersRaw: any[] = await Order.findAll({
      where: { userId: user.id, deleted: false },
      order: [['createdAt', 'DESC']]
    })
    const userOrders = ordersRaw.map((o: any) => o.toJSON())

    res.render('admin/pages/users/detail.pug', {
      titlePage: `User Detail: ${user.fullName}`,
      user,
      userOrders
    })
  } catch (error) {
    console.error('User Detail Error:', error)
    res.redirect('/admin/users')
  }
}

// 3. [ GET ] /admin/users/create
export const createPage = async (req: Request, res: Response) => {
  const roles = await Role.findAll({ where: { deleted: false }, raw: true })
  res.render('admin/pages/users/create.pug', {
    titlePage: 'Create New User',
    roles
  })
}

// [ POST ] /admin/users/create
export const createPost = async (req: Request, res: Response) => {
  try {
    // [BẢO MẬT 1] Xác định người đang thực hiện thao tác có phải Super Admin hay không
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'

    const fullName = (req.body.fullName || '').trim()
    const email = (req.body.email || '').trim().toLowerCase()
    const password = (req.body.password || '').trim()

    if (!fullName || !email || !password) {
      return res.json({ code: 400, message: 'Full name, email, and password are required!' })
    }

    // [BẢO MẬT 2] Chặn Staff tự tạo một tài khoản mới có vai trò Super Admin (leo thang đặc quyền)
    const requestedRole = ['admin', 'staff', 'client'].includes(req.body.role) ? req.body.role : 'client'
    if (!isSuperAdmin && requestedRole === 'admin') {
      return res.json({
        code: 403,
        message: 'Access denied: Only Super Admin can create another Administrator account!'
      })
    }

    const exists = await User.findOne({ where: { email } })
    if (exists) {
      return res.json({ code: 400, message: `Email "${email}" is already registered!` })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const roleId = requestedRole !== 'client' && req.body.roleId ? Number(req.body.roleId) : null
    const avatar = (req.body.avatar || req.body.avatarUrl || '/uploads/default-avatar.png').trim()

    await User.create({
      fullName,
      email,
      password: hashedPassword,
      phone: (req.body.phone || '').trim(),
      avatar,
      role: requestedRole,
      roleId,
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
      tokenUser: generateRandomString(30),
      deleted: false
    })

    res.json({
      code: 200,
      message: `Created account "${fullName}" successfully!`,
      redirectUrl: '/admin/users'
    })
  } catch (error) {
    console.error('Create User Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while creating account.' })
  }
}

// 4. [ GET ] /admin/users/edit/:id
export const editPage = async (req: Request, res: Response) => {
  try {
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'

    const [userRaw, roles] = await Promise.all([
      User.findOne({ where: { id: req.params.id, deleted: false } }) as Promise<any>,
      Role.findAll({ where: { deleted: false }, raw: true })
    ])
    if (!userRaw) return res.redirect('/admin/users')

    // [BẢO MẬT 3] Nếu Staff cố tình gõ URL /admin/users/edit/:id của Super Admin -> đẩy về danh sách
    if (!isSuperAdmin && userRaw.role === 'admin') {
      return res.redirect('/admin/users')
    }

    const user = userRaw.toJSON()
    delete user.password

    res.render('admin/pages/users/edit.pug', {
      titlePage: `Edit User: ${user.fullName}`,
      user,
      roles
    })
  } catch (error) {
    console.error('Edit User Page Error:', error)
    res.redirect('/admin/users')
  }
}

// [ PATCH ] /admin/users/edit/:id
export const editPatch = async (req: Request, res: Response) => {
  try {
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'

    const user: any = await User.findOne({ where: { id: req.params.id, deleted: false } })
    if (!user) return res.json({ code: 404, message: 'Account not found!' })

    const isSelf = currentAdmin && Number(currentAdmin.id) === Number(user.id)

    // [BẢO MẬT 4] Staff tuyệt đối không được chỉnh sửa thông tin hay đổi mật khẩu của Super Admin
    if (!isSuperAdmin && user.role === 'admin') {
      return res.json({
        code: 403,
        message: 'Access denied: Staff accounts cannot modify a Super Admin account!'
      })
    }

    const fullName = (req.body.fullName || '').trim()
    const email = (req.body.email || '').trim().toLowerCase()
    if (!fullName || !email) {
      return res.json({ code: 400, message: 'Full name and email are required!' })
    }

    const emailConflict = await User.findOne({
      where: { email, id: { [Op.ne]: user.id } }
    })
    if (emailConflict) {
      return res.json({ code: 400, message: `Email "${email}" is already used by another account!` })
    }

    let nextRole = ['admin', 'staff', 'client'].includes(req.body.role) ? req.body.role : user.role
    let nextStatus = req.body.status === 'inactive' ? 'inactive' : 'active'
    let nextRoleId = nextRole !== 'client' && req.body.roleId ? Number(req.body.roleId) : null

    // [BẢO MẬT 5] Super Admin không thể tự hạ cấp chính mình xuống Staff/Client hoặc tự khóa tài khoản mình
    if (isSuperAdmin && isSelf) {
      if (nextRole !== 'admin') {
        return res.json({
          code: 403,
          message: 'Super Admin cannot demote their own account to Staff or Client!'
        })
      }
      if (nextStatus === 'inactive') {
        return res.json({
          code: 403,
          message: 'Super Admin cannot deactivate their own active account!'
        })
      }
    }

    // [BẢO MẬT 6] Staff không được nâng cấp bất kỳ tài khoản nào (kể cả chính mình) lên Super Admin
    if (!isSuperAdmin && nextRole === 'admin') {
      return res.json({
        code: 403,
        message: 'Access denied: You do not have permission to assign the Super Admin role!'
      })
    }

    // [BẢO MẬT 7] Khi Staff tự sửa hồ sơ cá nhân: ép giữ nguyên role, roleId và status hiện tại (chống tự nâng nhóm quyền)
    if (!isSuperAdmin && isSelf) {
      nextRole = user.role
      nextRoleId = user.roleId
      nextStatus = user.status
    }

    const avatar = (req.body.avatar || req.body.avatarUrl || user.avatar).trim()

    const updatePayload: any = {
      fullName,
      email,
      phone: (req.body.phone || '').trim(),
      avatar,
      role: nextRole,
      roleId: nextRoleId,
      status: nextStatus
    }

    const newPassword = (req.body.password || '').trim()
    if (newPassword) {
      updatePayload.password = await bcrypt.hash(newPassword, 10)
    }

    await user.update(updatePayload)

    res.json({
      code: 200,
      message: `Updated account "${fullName}" successfully!`,
      redirectUrl: '/admin/users'
    })
  } catch (error) {
    console.error('Update User Error:', error)
    res.status(500).json({ code: 500, message: 'Server error while updating account.' })
  }
}

// 5. [ DELETE ] /admin/users/delete/:id
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'

    const user: any = await User.findOne({ where: { id: req.params.id, deleted: false } })
    if (!user) return res.json({ code: 404, message: 'Account not found!' })

    // [BẢO MẬT 8] Cấm mọi tài khoản tự xóa chính mình
    if (currentAdmin && Number(currentAdmin.id) === Number(user.id)) {
      return res.json({ code: 400, message: 'You cannot delete your currently logged-in account!' })
    }

    // [BẢO MẬT 9] Cấm Staff xóa tài khoản Super Admin
    if (!isSuperAdmin && user.role === 'admin') {
      return res.json({
        code: 403,
        message: 'Access denied: Staff accounts cannot delete a Super Admin account!'
      })
    }

    await user.update({ deleted: true, deletedAt: new Date() })
    res.json({ code: 200, message: `Deleted account "${user.fullName}".` })
  } catch (error) {
    console.error('Delete User Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete account.' })
  }
}

// 6. [ POST ] /admin/users/duplicate/:id
export const duplicateItem = async (req: Request, res: Response) => {
  try {
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'

    const sourceRaw: any = await User.findOne({ where: { id: req.params.id, deleted: false } })
    if (!sourceRaw) return res.json({ code: 404, message: 'Source account not found!' })

    // [BẢO MẬT 10] Cấm Staff nhân bản tài khoản Super Admin (vì bản sao sẽ mang role = 'admin')
    if (!isSuperAdmin && sourceRaw.role === 'admin') {
      return res.json({
        code: 403,
        message: 'Access denied: Staff accounts cannot clone a Super Admin account!'
      })
    }

    const src = sourceRaw.toJSON()
    const suffix = generateRandomString(3).toLowerCase()

    await User.create({
      fullName: `${src.fullName} (Copy)`,
      email: `copy_${suffix}_${src.email}`,
      password: src.password,
      phone: src.phone,
      avatar: src.avatar,
      role: src.role,
      roleId: src.roleId,
      status: 'inactive',
      tokenUser: generateRandomString(30),
      deleted: false
    })

    res.json({ code: 200, message: `Duplicated account "${src.fullName}" successfully!` })
  } catch (error) {
    console.error('Duplicate User Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to duplicate account.' })
  }
}

// 7. [ PATCH ] /admin/users/change-multi
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one account.' })
    }

    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'
    const currentAdminId = currentAdmin ? Number(currentAdmin.id) : -1

    // Loại bỏ ID của chính người đang đăng nhập khỏi danh sách thao tác hàng loạt
    const candidateIds = ids
      .map(Number)
      .filter((n) => !isNaN(n) && n !== currentAdminId)

    if (candidateIds.length === 0) {
      return res.json({ code: 400, message: 'No valid target accounts selected.' })
    }

    // [BẢO MẬT 11] Nếu người thao tác là Staff, tự động lọc bỏ toàn bộ ID của Super Admin khỏi danh sách xóa/khóa hàng loạt
    const targetWhere: any = { id: { [Op.in]: candidateIds }, deleted: false }
    if (!isSuperAdmin) {
      targetWhere.role = { [Op.ne]: 'admin' }
    }

    const allowedTargets: any[] = await User.findAll({
      where: targetWhere,
      attributes: ['id'],
      raw: true
    })
    const numericIds = allowedTargets.map((item) => Number(item.id))

    if (numericIds.length === 0) {
      return res.json({
        code: 403,
        message: 'No permitted target accounts selected (Super Admin accounts are protected).'
      })
    }

    switch (type) {
      case 'delete-all': {
        await User.update(
          { deleted: true, deletedAt: new Date() },
          { where: { id: { [Op.in]: numericIds } } }
        )
        return res.json({ code: 200, message: `Deleted ${numericIds.length} selected accounts.` })
      }
      case 'active':
      case 'inactive': {
        await User.update({ status: type }, { where: { id: { [Op.in]: numericIds } } })
        return res.json({
          code: 200,
          message: `Updated status to "${type}" for ${numericIds.length} accounts.`
        })
      }
      default:
        return res.json({ code: 400, message: 'Unsupported bulk action!' })
    }
  } catch (error) {
    console.error('Change Multi Users Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 8. [ GET ] /admin/users/export
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()
    const whereCondition: any = { deleted: false }

    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const usersRaw: any[] = await User.findAll({
      where: whereCondition,
      order: [['createdAt', 'DESC']]
    })

    const rows = usersRaw.map((item: any) => {
      const u = item.toJSON()
      return {
        fullName: u.fullName || '',
        email: u.email || '',
        phone: u.phone || '',
        role: u.role || 'client',
        roleId: u.roleId ?? '',
        status: u.status || 'active'
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'users-export',
      sheetName: 'Users',
      xmlRootTag: 'users',
      xmlItemTag: 'user'
    })
  } catch (error) {
    console.error('Export Users Error:', error)
    res.status(500).send('Export failed.')
  }
}

// 9. [ POST ] /admin/users/import
export const importData = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, message: 'Please select a valid .xlsx, .json, or .xml file.' })
    }
    const rawRecords = await parseImportFile(req.file, 'users', 'user')
    if (!rawRecords.length) {
      return res.json({ code: 400, message: 'Uploaded file contains no user records.' })
    }

    // [BẢO MẬT 12] Chặn Staff import file Excel/JSON chứa cột role = 'admin' để tạo tài khoản Super Admin lậu
    const currentAdmin = res.locals.adminUser
    const isSuperAdmin = currentAdmin && currentAdmin.role === 'admin'
    const allowedRoles = isSuperAdmin ? ['admin', 'staff', 'client'] : ['staff', 'client']

    const defaultHashedPassword = await bcrypt.hash('123456', 10)
    const validUsers = []

    for (const r of rawRecords) {
      if (!r || !r.fullName || !r.email) continue
      const email = String(r.email).trim().toLowerCase()
      const exists = await User.findOne({ where: { email } })
      if (exists) continue

      const importedRole = allowedRoles.includes(r.role) ? r.role : 'client'

      validUsers.push({
        fullName: String(r.fullName).trim(),
        email,
        password: defaultHashedPassword,
        phone: r.phone ? String(r.phone).trim() : '',
        avatar: '/uploads/default-avatar.png',
        role: importedRole,
        roleId: importedRole !== 'client' && r.roleId ? Number(r.roleId) : null,
        status: r.status === 'inactive' ? 'inactive' : 'active',
        tokenUser: generateRandomString(30),
        deleted: false
      })
    }

    if (validUsers.length > 0) {
      await User.bulkCreate(validUsers)
    }

    res.json({
      code: 200,
      message: `Imported ${validUsers.length} new accounts (default password: 123456).`
    })
  } catch (error) {
    console.error('Import Users Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to import users.' })
  }
}