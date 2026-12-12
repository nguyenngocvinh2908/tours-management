import { Router } from 'express'
import multer from 'multer'
import * as controller from '../../controllers/admin/role'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()
const uploadDataFile = multer({ storage: multer.memoryStorage() })

router.get('/', requirePermission('roles_view'), controller.index)

router.get('/create', requirePermission('roles_create'), controller.createPage)
router.post('/create', requirePermission('roles_create'), controller.createPost)

router.get('/edit/:id', requirePermission('roles_edit'), controller.editPage)
router.patch('/edit/:id', requirePermission('roles_edit'), controller.editPatch)

router.get('/permissions', requirePermission('roles_permissions'), controller.permissionsPage)
router.patch('/permissions', requirePermission('roles_permissions'), controller.permissionsPatch)

router.delete('/delete/:id', requirePermission('roles_delete'), controller.deleteItem)
router.post('/duplicate/:id', requirePermission('roles_create'), controller.duplicateItem)
router.patch('/change-multi', requirePermission('roles_edit'), controller.changeMulti)

router.get('/export', requirePermission('roles_view'), controller.exportData)
router.post('/import', requirePermission('roles_create'), uploadDataFile.single('file'), controller.importData)

export const AdminRoleRouter: Router = router