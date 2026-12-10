import { Router } from "express"
import * as controller from '../../controllers/client/home'

const router: Router = Router()

router.get('/', controller.index)

export const HomeRouter: Router = router


