import { Router } from 'express'
import * as controller from '../../controllers/admin/dashboard'
import { requirePermission } from '../../middlewares/admin/auth'

const router: Router = Router()

router.get('/', requirePermission('dashboard_view'), controller.index)

export const AdminDashboardRouter: Router = router