import { Router } from 'express'
import multer from 'multer'
import * as controller from '../../controllers/admin/user'
import uploadImage from '../../helpers/multer'
import { uploadSingle } from '../../middlewares/admin/uploadCloud'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()
const uploadDataFile = multer({ storage: multer.memoryStorage() })

router.get('/', requirePermission('users_view'), controller.index)
router.get('/detail/:id', requirePermission('users_view'), controller.detail)

router.get('/create', requirePermission('users_create'), controller.createPage)
router.post(
  '/create',
  requirePermission('users_create'),
  uploadImage.single('avatar'),
  uploadSingle('tours-management/avatars', false),
  controller.createPost
)

router.get('/edit/:id', requirePermission('users_edit'), controller.editPage)
router.patch(
  '/edit/:id',
  requirePermission('users_edit'),
  uploadImage.single('avatar'),
  uploadSingle('tours-management/avatars', false),
  controller.editPatch
)

router.delete('/delete/:id', requirePermission('users_delete'), controller.deleteItem)
router.post('/duplicate/:id', requirePermission('users_create'), controller.duplicateItem)
router.patch('/change-multi', requirePermission('users_edit'), controller.changeMulti)

router.get('/export', requirePermission('users_view'), controller.exportData)
router.post('/import', requirePermission('users_create'), uploadDataFile.single('file'), controller.importData)

export const AdminUserRouter: Router = router