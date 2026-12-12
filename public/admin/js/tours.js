document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo toàn bộ thao tác CRUD DataGrid dùng chung
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/tours`,
    singularLabel: 'tour',
    pluralLabel: 'tours',
    deleteBtnSelector: '.btn-delete-tour',
    duplicateBtnSelector: '.btn-duplicate-tour',
    bulkBtnSelector: '.btn-bulk-action',
    exportBtnSelector: '.btn-export-tours',
    importFormId: 'importToursForm'
  })

  // 2. Chuyển ảnh Gallery trên trang xem chi tiết (detail.pug)
  const mainDetailImg = document.getElementById('detailMainImage')
  const galleryThumbs = document.querySelectorAll('.detail-gallery-thumb')
  if (mainDetailImg && galleryThumbs.length > 0) {
    galleryThumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => {
        mainDetailImg.src = thumb.dataset.src || thumb.src
        galleryThumbs.forEach((t) => t.classList.remove('active'))
        thumb.classList.add('active')
      })
    })
  }

  // 3. Xem trước tối đa 6 ảnh khi chọn file upload (create.pug & edit.pug)
  const imagesInput = document.getElementById('images')
  const previewContainer = document.getElementById('tourImagePreview')
  if (imagesInput && previewContainer) {
    imagesInput.addEventListener('change', () => {
      previewContainer.innerHTML = ''
      const files = Array.from(imagesInput.files || []).slice(0, 6)
      files.forEach((file) => {
        const reader = new FileReader()
        reader.onload = (ev) => {
          const img = document.createElement('img')
          img.src = ev.target.result
          img.className = 'tour-form-preview-item'
          previewContainer.appendChild(img)
        }
        reader.readAsDataURL(file)
      })
    })
  }

  // 4. Submit form Thêm mới & Cập nhật Tour
  const tourForm = document.getElementById('tourForm')
  if (tourForm) {
    tourForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const mode = tourForm.dataset.mode
      const tourId = tourForm.dataset.tourId
      const btnSave = document.getElementById('btnSaveTour')
      const originalHtml = btnSave.innerHTML

      const formData = new FormData(tourForm)
      const url =
        mode === 'edit' ? `${PREFIX_ADMIN}/tours/edit/${tourId}` : `${PREFIX_ADMIN}/tours/create`
      const method = mode === 'edit' ? 'PATCH' : 'POST'

      try {
        btnSave.disabled = true
        btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'

        const res = await fetch(url, { method, body: formData })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/tours`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to save tour.', 'error')
      }
    })
  }
})

// const mainDetailImg = document.getElementById('mainTourDetailImg')
//   if (mainDetailImg) {
//     document.querySelectorAll('.tour-detail-thumb').forEach((thumb) => {
//       thumb.addEventListener('click', () => {
//         mainDetailImg.src = thumb.src
//         document.querySelectorAll('.tour-detail-thumb').forEach((t) => t.classList.remove('border-primary'))
//         thumb.classList.add('border-primary')
//       })
//     })
//   }