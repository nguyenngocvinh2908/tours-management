import { Router } from "express"
import * as controller from '../../controllers/client/user'
import * as auth from '../../middlewares/client/auth'
import upload from '../../helpers/multer'
import { uploadSingle } from '../../middlewares/client/uploadCloud'

const router: Router = Router()

router.get('/register', auth.checkGuest, controller.register)

router.post('/register', auth.checkGuest, controller.registerPost)

router.get('/login', auth.checkGuest, controller.login)

router.post('/login', auth.checkGuest, controller.loginPost)

router.get('/logout', auth.requireAuth, controller.logout)

router.get('/verify-email', auth.checkGuest, controller.verifyEmail)

router.get('/forgot-password', auth.checkGuest, controller.forgotPassword)

router.post('/forgot-password', auth.checkGuest, controller.forgotPasswordPost)

router.get('/reset-password', auth.checkGuest, controller.resetPassword)

router.post('/reset-password', auth.checkGuest, controller.resetPasswordPost)

// [ GET ] /user/profile - Hiển thị trang thông tin cá nhân
router.get('/profile', auth.requireAuth, controller.profile)

// [ POST ] /user/profile - Cập nhật thông tin cá nhân
router.post('/profile', auth.requireAuth, upload.single('avatar'), uploadSingle, controller.profilePost)

// [ POST ] /user/change-password - Đổi mật khẩu
router.post('/change-password', auth.requireAuth, controller.changePasswordPost)

// [ GET ] /user/orders - Bắt buộc đăng nhập qua requireAuth trước khi vào trang lịch sử đơn hàng
router.get('/orders', auth.requireAuth, controller.orders)

// [ POST ] /user/orders/cancel/:orderCode - API hủy đơn hàng (bảo vệ bằng requireAuth)
router.post('/orders/cancel/:orderCode', auth.requireAuth, controller.cancelOrder)

export const UserRouter: Router = router