import { Request, Response } from 'express'

export const changeLanguage = (req: Request, res: Response) => {
  const { code } = req.params
  const lang = code === 'vi' ? 'vi' : 'en'

  res.cookie('lang', lang, {
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 ngày
    httpOnly: true,
    sameSite: 'lax',
  })

  const backUrl = req.get('Referer') || '/'
  return res.redirect(backUrl)
}