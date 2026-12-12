import { Request, Response } from 'express'
import { Op } from 'sequelize'
import Role from '../../models/role'
import User from '../../models/user'
import { PERMISSION_MODULES, parsePermissions } from '../../helpers/permissions'
import { sendExportResponse, parseImportFile } from '../../helpers/importExport'

// 1. [ GET ] /admin/roles - Danh sách Nhóm quyền
export const index = async (req: Request, res: Response) => {
  try {
    const keyword = ((req.query.keyword as string) || '').trim()
    const rawLimit = parseInt((req.query.limit as string) || '10', 10)
    const limitItems = [10, 15, 25, 50].includes(rawLimit) ? rawLimit : 10
    const rawPage = parseInt((req.query.page as string) || '1', 10)
    const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

    const whereCondition: any = { deleted: false }
    if (keyword) {
      whereCondition[Op.or] = [
        { title: { [Op.like]: `%${keyword}%` } },
        { description: { [Op.like]: `%${keyword}%` } }
      ]
    }

    const totalRecords = await Role.count({ where: whereCondition })
    const totalPages = Math.max(1, Math.ceil(totalRecords / limitItems))
    const safePage = currentPage > totalPages ? totalPages : currentPage
    const offset = (safePage - 1) * limitItems

    const rolesRaw: any[] = await Role.findAll({
      where: whereCondition,
      order: [['id', 'ASC']],
      limit: limitItems,
      offset
    })

    const roles = await Promise.all(
      rolesRaw.map(async (item: any) => {
        const role = item.toJSON()
        role.permissionsList = parsePermissions(role.permissions)
        role.userCount = await User.count({ where: { roleId: role.id, deleted: false } })
        return role
      })
    )

    res.render('admin/pages/roles/index.pug', {
      titlePage: 'Roles Management',
      roles,
      keyword,
      pagination: { currentPage: safePage, totalPages, totalRecords, limitItems }
    })
  } catch (error) {
    console.error('Admin Roles Index Error:', error)
    res.render('admin/pages/roles/index.pug', {
      titlePage: 'Roles Management',
      roles: [],
      keyword: '',
      pagination: { currentPage: 1, totalPages: 1, totalRecords: 0, limitItems: 10 }
    })
  }
}

// 2. [ GET ] /admin/roles/create
export const createPage = (req: Request, res: Response) => {
  res.render('admin/pages/roles/create.pug', {
    titlePage: 'Create New Role'
  })
}

// [ POST ] /admin/roles/create
export const createPost = async (req: Request, res: Response) => {
  try {
    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Role title is required!' })

    await Role.create({
      title,
      description: (req.body.description || '').trim(),
      permissions: '[]',
      deleted: false
    })

    res.json({
      code: 200,
      message: `Created role "${title}" successfully!`,
      redirectUrl: '/admin/roles'
    })
  } catch (error) {
    console.error('Create Role Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to create role.' })
  }
}

// 3. [ GET ] /admin/roles/edit/:id
export const editPage = async (req: Request, res: Response) => {
  try {
    const roleRaw: any = await Role.findOne({ where: { id: req.params.id, deleted: false } })
    if (!roleRaw) return res.redirect('/admin/roles')

    res.render('admin/pages/roles/edit.pug', {
      titlePage: `Edit Role: ${roleRaw.title}`,
      role: roleRaw.toJSON()
    })
  } catch (error) {
    console.error('Edit Role Page Error:', error)
    res.redirect('/admin/roles')
  }
}

// [ PATCH ] /admin/roles/edit/:id
export const editPatch = async (req: Request, res: Response) => {
  try {
    const role: any = await Role.findOne({ where: { id: req.params.id, deleted: false } })
    if (!role) return res.json({ code: 404, message: 'Role not found!' })

    const title = (req.body.title || '').trim()
    if (!title) return res.json({ code: 400, message: 'Role title is required!' })

    await role.update({
      title,
      description: (req.body.description || '').trim()
    })

    res.json({
      code: 200,
      message: `Updated role "${title}" successfully!`,
      redirectUrl: '/admin/roles'
    })
  } catch (error) {
    console.error('Update Role Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to update role.' })
  }
}

// 4. [ GET ] /admin/roles/permissions - Giao diện Ma trận tick chọn phân quyền
export const permissionsPage = async (req: Request, res: Response) => {
  try {
    const rolesRaw: any[] = await Role.findAll({
      where: { deleted: false },
      order: [['id', 'ASC']]
    })

    const roles = rolesRaw.map((item: any) => {
      const role = item.toJSON()
      role.permissionsList = parsePermissions(role.permissions)
      return role
    })

    res.render('admin/pages/roles/permissions.pug', {
      titlePage: 'Permissions Matrix',
      roles,
      permissionModules: PERMISSION_MODULES
    })
  } catch (error) {
    console.error('Permissions Page Error:', error)
    res.redirect('/admin/roles')
  }
}

// [ PATCH ] /admin/roles/permissions - Lưu ma trận phân quyền cho toàn bộ Roles
export const permissionsPatch = async (req: Request, res: Response) => {
  try {
    const { items } = req.body
    if (!Array.isArray(items)) {
      return res.json({ code: 400, message: 'Invalid permissions payload.' })
    }

    for (const item of items) {
      const roleId = Number(item.id)
      const perms = Array.isArray(item.permissions) ? item.permissions.map(String) : []
      if (!isNaN(roleId)) {
        await Role.update(
          { permissions: JSON.stringify(perms) },
          { where: { id: roleId, deleted: false } }
        )
      }
    }

    res.json({ code: 200, message: 'Permissions matrix saved successfully!' })
  } catch (error) {
    console.error('Save Permissions Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to save permissions.' })
  }
}

// 5. [ DELETE ] /admin/roles/delete/:id
export const deleteItem = async (req: Request, res: Response) => {
  try {
    const role: any = await Role.findOne({ where: { id: req.params.id, deleted: false } })
    if (!role) return res.json({ code: 404, message: 'Role not found!' })

    await role.update({ deleted: true, deletedAt: new Date() })
    await User.update({ roleId: null }, { where: { roleId: role.id } })

    res.json({ code: 200, message: `Deleted role "${role.title}".` })
  } catch (error) {
    console.error('Delete Role Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to delete role.' })
  }
}

// 6. [ POST ] /admin/roles/duplicate/:id
export const duplicateItem = async (req: Request, res: Response) => {
  try {
    const sourceRaw: any = await Role.findOne({ where: { id: req.params.id, deleted: false } })
    if (!sourceRaw) return res.json({ code: 404, message: 'Source role not found!' })

    const src = sourceRaw.toJSON()
    await Role.create({
      title: `${src.title} (Copy)`,
      description: src.description,
      permissions: src.permissions || '[]',
      deleted: false
    })

    res.json({ code: 200, message: `Duplicated role "${src.title}" successfully!` })
  } catch (error) {
    console.error('Duplicate Role Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to duplicate role.' })
  }
}

// 7. [ PATCH ] /admin/roles/change-multi
export const changeMulti = async (req: Request, res: Response) => {
  try {
    const { type, ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ code: 400, message: 'Please select at least one role.' })
    }
    const numericIds = ids.map(Number).filter((n) => !isNaN(n))

    if (type === 'delete-all') {
      await Role.update(
        { deleted: true, deletedAt: new Date() },
        { where: { id: { [Op.in]: numericIds } } }
      )
      await User.update({ roleId: null }, { where: { roleId: { [Op.in]: numericIds } } })
      return res.json({ code: 200, message: `Deleted ${numericIds.length} selected roles.` })
    }

    if (type === 'duplicate-all') {
      const sources: any[] = await Role.findAll({
        where: { id: { [Op.in]: numericIds }, deleted: false }
      })
      await Role.bulkCreate(
        sources.map((item: any) => {
          const src = item.toJSON()
          return {
            title: `${src.title} (Copy)`,
            description: src.description,
            permissions: src.permissions || '[]',
            deleted: false
          }
        })
      )
      return res.json({ code: 200, message: `Duplicated ${sources.length} selected roles.` })
    }

    res.json({ code: 400, message: 'Unsupported bulk action!' })
  } catch (error) {
    console.error('Change Multi Roles Error:', error)
    res.status(500).json({ code: 500, message: 'Bulk action failed.' })
  }
}

// 8. [ GET ] /admin/roles/export
export const exportData = async (req: Request, res: Response) => {
  try {
    const format = ((req.query.format as string) || 'xlsx').toLowerCase()
    const idsParam = ((req.query.ids as string) || '').trim()
    const whereCondition: any = { deleted: false }

    if (idsParam) {
      const idList = idsParam.split(',').map(Number).filter((n) => !isNaN(n))
      if (idList.length > 0) whereCondition.id = { [Op.in]: idList }
    }

    const rolesRaw: any[] = await Role.findAll({ where: whereCondition, order: [['id', 'ASC']] })
    const rows = rolesRaw.map((item: any) => {
      const r = item.toJSON()
      return {
        title: r.title || '',
        description: r.description || '',
        permissions: r.permissions || '[]'
      }
    })

    return sendExportResponse(res, rows, {
      format,
      filePrefix: 'roles-export',
      sheetName: 'Roles',
      xmlRootTag: 'roles',
      xmlItemTag: 'role'
    })
  } catch (error) {
    console.error('Export Roles Error:', error)
    res.status(500).send('Export failed.')
  }
}

// 9. [ POST ] /admin/roles/import
export const importData = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, message: 'Please select a valid .xlsx, .json, or .xml file.' })
    }
    const rawRecords = await parseImportFile(req.file, 'roles', 'role')
    if (!rawRecords.length) {
      return res.json({ code: 400, message: 'Uploaded file contains no role records.' })
    }

    const validRoles = rawRecords
      .filter((r) => r && r.title)
      .map((r) => ({
        title: String(r.title).trim(),
        description: r.description ? String(r.description).trim() : '',
        permissions: r.permissions ? String(r.permissions) : '[]',
        deleted: false
      }))

    await Role.bulkCreate(validRoles)
    res.json({ code: 200, message: `Successfully imported ${validRoles.length} roles!` })
  } catch (error) {
    console.error('Import Roles Error:', error)
    res.status(500).json({ code: 500, message: 'Failed to import roles.' })
  }
}