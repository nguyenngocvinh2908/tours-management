import { Request, Response, NextFunction } from 'express'
import en from '../../locales/en.json'
import vi from '../../locales/vi.json'

type LangCode = 'en' | 'vi'

const dictionaries: Record<LangCode, Record<string, any>> = {
  en,
  vi,
}

const getNestedValue = (obj: Record<string, any>, path: string): string => {
  const result = path.split('.').reduce<any>((acc, part) => (acc ? acc[part] : undefined), obj)
  return typeof result === 'string' ? result : path
}

export const i18nMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const cookieLang = req.cookies?.lang
  const currentLang: LangCode = cookieLang === 'vi' ? 'vi' : 'en'

  res.locals.currentLang = currentLang
  res.locals.t = (key: string): string => {
    return getNestedValue(dictionaries[currentLang], key)
  }

  next()
}