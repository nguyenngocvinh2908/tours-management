document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo toàn bộ thao tác CRUD DataGrid dùng chung
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/categories`,
    singularLabel: 'category',
    pluralLabel: 'categories',
    deleteBtnSelector: '.btn-delete-category',
    duplicateBtnSelector: '.btn-duplicate-category',
    bulkBtnSelector: '.btn-bulk-category',
    exportBtnSelector: '.btn-export-categories',
    importFormId: 'importCategoriesForm'
  })

  // 2. Xem trước 1 ảnh bìa khi chọn file upload (create.pug & edit.pug)
  const imageInput = document.getElementById('image')
  const previewBox = document.getElementById('categoryImagePreviewBox')
  const previewImg = document.getElementById('categoryImagePreview')
  if (imageInput && previewBox && previewImg) {
    imageInput.addEventListener('change', () => {
      const file = imageInput.files && imageInput.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        previewImg.src = ev.target.result
        previewBox.classList.remove('d-none')
      }
      reader.readAsDataURL(file)
    })
  }

  // 3. Submit form Thêm mới & Cập nhật Danh mục
  const categoryForm = document.getElementById('categoryForm')
  if (categoryForm) {
    categoryForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const mode = categoryForm.dataset.mode
      const categoryId = categoryForm.dataset.categoryId
      const btnSave = document.getElementById('btnSaveCategory')
      const originalHtml = btnSave.innerHTML

      const formData = new FormData(categoryForm)
      const url =
        mode === 'edit'
          ? `${PREFIX_ADMIN}/categories/edit/${categoryId}`
          : `${PREFIX_ADMIN}/categories/create`
      const method = mode === 'edit' ? 'PATCH' : 'POST'

      try {
        btnSave.disabled = true
        btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'

        const res = await fetch(url, { method, body: formData })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/categories`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to save category.', 'error')
      }
    })
  }
})