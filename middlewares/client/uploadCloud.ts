import { Request, Response, NextFunction } from 'express'
import multer from 'multer'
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

export const ocrUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (allowed.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Unsupported image format. Use JPG, PNG, or WEBP.'))
    }
  },
})