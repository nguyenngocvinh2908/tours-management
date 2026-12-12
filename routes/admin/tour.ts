import { Router } from 'express'
import multer from 'multer'
import * as controller from '../../controllers/admin/tour'
import uploadImage from '../../helpers/multer'
import { uploadMultiple } from '../../middlewares/admin/uploadCloud'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()
const uploadDataFile = multer({ storage: multer.memoryStorage() })

router.get('/', requirePermission('tours_view'), controller.index)
router.get('/detail/:id', requirePermission('tours_view'), controller.detail)

router.get('/create', requirePermission('tours_create'), controller.createPage)
router.post(
  '/create',
  requirePermission('tours_create'),
  uploadImage.fields([{ name: 'images', maxCount: 6 }]),
  uploadMultiple('tours-management/tours'),
  controller.createPost
)

router.get('/edit/:id', requirePermission('tours_edit'), controller.editPage)
router.patch(
  '/edit/:id',
  requirePermission('tours_edit'),
  uploadImage.fields([{ name: 'images', maxCount: 6 }]),
  uploadMultiple('tours-management/tours'),
  controller.editPatch
)

router.delete('/delete/:id', requirePermission('tours_delete'), controller.deleteItem)
router.post('/duplicate/:id', requirePermission('tours_create'), controller.duplicateItem)
router.patch('/change-multi', requirePermission('tours_edit'), controller.changeMulti)

router.get('/export', requirePermission('tours_view'), controller.exportData)
router.post('/import', requirePermission('tours_create'), uploadDataFile.single('file'), controller.importData)

export const AdminTourRouter: Router = router