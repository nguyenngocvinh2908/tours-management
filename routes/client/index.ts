import { Express } from 'express'
import { TourRouter } from './tour'
import { CategoryRouter } from './category'
import { SearchRouter } from './search'
import { CartRouter } from './cart'
import { CheckoutRouter } from './checkout'
import { UserRouter } from './user'
import { HomeRouter } from './home'
import { chatbotRoutes } from "./chatbot"
import { LangRouter } from './lang'

import { cartId } from '../../middlewares/client/cart'
import * as auth from '../../middlewares/client/auth'
import { i18nMiddleware } from '../../middlewares/client/i18n'

const clientRoutes = (app: Express) => {
  app.use(i18nMiddleware)

  app.use(cartId)

  app.use(auth.infoUser)

  app.use('/lang', LangRouter)

  app.use('/', HomeRouter)

  app.use('/user', UserRouter)

  app.use('/tours', TourRouter)

  app.use('/categories', CategoryRouter)

  app.use('/search', SearchRouter)

  app.use('/cart', CartRouter)
  
  app.use('/checkout', auth.requireAuth , CheckoutRouter)

  app.use("/api/chatbot", chatbotRoutes)
}

export default clientRoutes