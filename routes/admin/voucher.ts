import { Router } from 'express'
import multer from 'multer'
import * as controller from '../../controllers/admin/voucher'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()
const uploadDataFile = multer({ storage: multer.memoryStorage() })

router.get('/', requirePermission('vouchers_view'), controller.index)
router.get('/detail/:id', requirePermission('vouchers_view'), controller.detail)

router.get('/create', requirePermission('vouchers_create'), controller.createPage)
router.post('/create', requirePermission('vouchers_create'), controller.createPost)

router.get('/edit/:id', requirePermission('vouchers_edit'), controller.editPage)
router.patch('/edit/:id', requirePermission('vouchers_edit'), controller.editPatch)

router.delete('/delete/:id', requirePermission('vouchers_delete'), controller.deleteItem)
router.post('/duplicate/:id', requirePermission('vouchers_create'), controller.duplicateItem)
router.patch('/change-multi', requirePermission('vouchers_edit'), controller.changeMulti)

router.get('/export', requirePermission('vouchers_view'), controller.exportData)
router.post('/import', requirePermission('vouchers_create'), uploadDataFile.single('file'), controller.importData)

export const AdminVoucherRouter: Router = router