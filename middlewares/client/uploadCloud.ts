import { Request, Response, NextFunction } from 'express'
import 'multer'
import { uploadToCloudinary } from '../../helpers/uploadToCloudinary'

export const uploadSingle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.file) {
      const link = await uploadToCloudinary(req.file.buffer)
      req.body[req.file.fieldname] = link
    }
    next()
  } catch (error) {
    console.error('Cloudinary Upload Error:', error)
    next(error)
  }
}