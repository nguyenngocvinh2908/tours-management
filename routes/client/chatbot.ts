import { Router } from "express"
import * as controller from "../../controllers/client/chatbot"
import { ocrUpload } from "../../middlewares/client/uploadCloud"

const router: Router = Router()

router.post("/ask", controller.askChatbot)

router.post("/ocr", ocrUpload.single("image"), controller.ocrChatbotImage)

export const chatbotRoutes: Router = router