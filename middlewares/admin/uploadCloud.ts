import { Request, Response, NextFunction } from 'express'
import { uploadToCloudinary } from '../../helpers/uploadToCloudinary'

// 1. Dùng cho upload 1 ảnh (VD: Avatar, Thumbnail Category)
export const uploadSingle = (folder = 'tours-management/others', isAvatar = false) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (req.file) {
        const url = await uploadToCloudinary(req.file.buffer, { folder, isAvatar })
        req.body[req.file.fieldname] = url
      }
      next()
    } catch (error) {
      console.error('Upload Single Cloud Error:', error)
      res.status(500).json({ code: 500, message: 'Failed to upload image to Cloudinary.' })
    }
  }
}

// 2. Dùng cho upload nhiều ảnh (VD: Danh sách ảnh Tour)
export const uploadMultiple = (folder = 'tours-management/tours') => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const files = req.files as Express.Multer.File[] | undefined
      if (files && files.length > 0) {
        const urls = await Promise.all(
          files.map((file) => uploadToCloudinary(file.buffer, { folder, isAvatar: false }))
        )
        req.body.uploadedImages = urls
      } else {
        req.body.uploadedImages = []
      }
      next()
    } catch (error) {
      console.error('Upload Multiple Cloud Error:', error)
      res.status(500).json({ code: 500, message: 'Failed to upload images to Cloudinary.' })
    }
  }
}