import { Router } from "express"
import * as controller from "../../controllers/client/chatbot"

const router: Router = Router()

router.post("/ask", controller.askChatbot)

export const chatbotRoutes: Router = router