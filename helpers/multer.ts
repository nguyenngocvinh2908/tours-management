import multer from 'multer'

// Lưu tạm file vào RAM (req.file.buffer) để stream thẳng lên Cloudinary
const storage = multer.memoryStorage()

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // Giới hạn tối đa 5MB mỗi file
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Chỉ chấp nhận tệp định dạng hình ảnh!'))
    }
  }
})

export default upload