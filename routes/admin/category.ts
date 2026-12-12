import { Router } from 'express'
import multer from 'multer'
import * as controller from '../../controllers/admin/category'
import uploadImage from '../../helpers/multer'
import { uploadSingle } from '../../middlewares/admin/uploadCloud'

const router: Router = Router()
const uploadDataFile = multer({ storage: multer.memoryStorage() })

router.get('/', controller.index)
router.get('/detail/:id', controller.detail)

router.get('/create', controller.createPage)
router.post(
  '/create',
  uploadImage.single('image'),
  uploadSingle('tours-management/categories', false),
  controller.createPost
)

router.get('/edit/:id', controller.editPage)
router.patch(
  '/edit/:id',
  uploadImage.single('image'),
  uploadSingle('tours-management/categories', false),
  controller.editPatch
)

router.delete('/delete/:id', controller.deleteItem)
router.post('/duplicate/:id', controller.duplicateItem)
router.patch('/change-multi', controller.changeMulti)

router.get('/export', controller.exportData)
router.post('/import', uploadDataFile.single('file'), controller.importData)

export const AdminCategoryRouter: Router = router