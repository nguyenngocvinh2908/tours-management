import streamifier from 'streamifier'
import cloudinary from '../config/cloudinary'

interface UploadOptions {
  folder?: string
  isAvatar?: boolean
}

const streamUpload = (buffer: Buffer, options: UploadOptions = {}): Promise<any> => {
  const folder = options.folder || 'tours-management/avatars'
  const isAvatar = options.isAvatar !== undefined ? options.isAvatar : true

  const transformation = isAvatar
    ? [
        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
        { quality: 'auto', fetch_format: 'auto' }
      ]
    : [{ quality: 'auto', fetch_format: 'auto' }]

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        transformation
      },
      (error, result) => {
        if (result) {
          resolve(result)
        } else {
          reject(error)
        }
      }
    )

    streamifier.createReadStream(buffer).pipe(stream)
  })
}

export const uploadToCloudinary = async (
  buffer: Buffer,
  options: UploadOptions = {}
): Promise<string> => {
  const result = await streamUpload(buffer, options)
  return result.secure_url
}