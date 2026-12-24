import { Router } from 'express'
import * as controller from '../../controllers/client/lang'

const router: Router = Router()

router.get('/:code', controller.changeLanguage)

export const LangRouter: Router = router