import streamifier from 'streamifier'
import cloudinary from '../config/cloudinary'

const streamUpload = (buffer: Buffer): Promise<any> => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'tours-management/avatars',
        transformation: [
          { width: 400, height: 400, crop: 'fill', gravity: 'face' },
          { quality: 'auto', fetch_format: 'auto' }
        ]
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

export const uploadToCloudinary = async (buffer: Buffer): Promise<string> => {
  console.log(buffer)
  const result = await streamUpload(buffer)
  return result.secure_url
}