export const getFirstImage = (images: string | null | undefined): string => {
  if (!images) return '/images/default-tour.jpg'
  try {
    const parsed = JSON.parse(images)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : '/images/default-tour.jpg'
  } catch {
    return images || '/images/default-tour.jpg'
  }
}

export const getAllImages = (images: string | null | undefined): string[] => {
  if (!images) return ['/images/default-tour.jpg']
  try {
    const parsed = JSON.parse(images)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['/images/default-tour.jpg']
  } catch {
    const list = images.split(',').map((url) => url.trim()).filter(Boolean)
    return list.length > 0 ? list : ['/images/default-tour.jpg']
  }
}