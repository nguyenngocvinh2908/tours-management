import { Router } from "express"
import * as controller from '../../controllers/client/checkout'
// Import middleware lấy thông tin user nếu đã đăng nhập (không bắt buộc đăng nhập vẫn vào được checkout)
import { infoUser } from '../../middlewares/client/auth'

const router: Router = Router()

router.use(infoUser)

router.get('/', controller.index)

router.post('/order', controller.orderPost)

router.get('/success/:orderCode', controller.successPage)

router.get('/error', controller.errorPage)

router.get('/check-status/:orderCode', controller.checkOrderStatus)

export const CheckoutRouter: Router = router