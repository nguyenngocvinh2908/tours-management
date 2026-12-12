import { Router } from 'express'
import * as controller from '../../controllers/admin/auth'
import { checkAdminGuest } from '../../middlewares/admin/auth'

const router: Router = Router()

router.get('/login', checkAdminGuest, controller.loginPage)
router.post('/login', controller.loginPost)
router.get('/logout', controller.logout)

export const AdminAuthRouter: Router = router