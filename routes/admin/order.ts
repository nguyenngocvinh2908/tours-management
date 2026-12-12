import { Router } from 'express'
import * as controller from '../../controllers/admin/order'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()

router.get('/', requirePermission('orders_view'), controller.index)
router.get('/detail/:id', requirePermission('orders_view'), controller.detail)

router.get('/edit/:id', requirePermission('orders_edit'), controller.editPage)
router.patch('/edit/:id', requirePermission('orders_edit'), controller.editPatch)

router.patch('/change-status/:id', requirePermission('orders_edit'), controller.changeStatus)
router.delete('/delete/:id', requirePermission('orders_delete'), controller.deleteItem)
router.patch('/change-multi', requirePermission('orders_edit'), controller.changeMulti)

router.get('/export', requirePermission('orders_view'), controller.exportData)

export const AdminOrderRouter: Router = router