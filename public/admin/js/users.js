document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo DataGrid CRUD dùng chung cho /admin/users
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/users`,
    singularLabel: 'account',
    pluralLabel: 'accounts',
    deleteBtnSelector: '.btn-delete-user',
    duplicateBtnSelector: '.btn-duplicate-user',
    bulkBtnSelector: '.btn-bulk-user',
    exportBtnSelector: '.btn-export-users',
    importFormId: 'importUsersForm'
  })

  // 2. Ẩn/hiện chọn RBAC Role Group khi đổi Account Type (client <-> staff/admin)
  const roleSelect = document.getElementById('role')
  const roleGroupWrapper = document.getElementById('roleGroupWrapper')
  if (roleSelect && roleGroupWrapper) {
    roleSelect.addEventListener('change', () => {
      if (roleSelect.value === 'client') {
        roleGroupWrapper.classList.add('d-none')
      } else {
        roleGroupWrapper.classList.remove('d-none')
      }
    })
  }

  // 3. Xem trước Avatar khi chọn file upload
  const avatarInput = document.getElementById('avatar')
  const avatarPreview = document.getElementById('avatarPreview')
  if (avatarInput && avatarPreview) {
    avatarInput.addEventListener('change', () => {
      const file = avatarInput.files && avatarInput.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        avatarPreview.src = ev.target.result
        avatarPreview.classList.remove('d-none')
      }
      reader.readAsDataURL(file)
    })
  }

  // 4. Submit Form Thêm mới & Cập nhật Người dùng (/admin/users/create & /edit/:id)
  const userForm = document.getElementById('userForm')
  if (userForm) {
    userForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const mode = userForm.dataset.mode
      const userId = userForm.dataset.userId
      const btnSave = document.getElementById('btnSaveUser')
      const originalHtml = btnSave.innerHTML

      const formData = new FormData(userForm)
      const url =
        mode === 'edit' ? `${PREFIX_ADMIN}/users/edit/${userId}` : `${PREFIX_ADMIN}/users/create`
      const method = mode === 'edit' ? 'PATCH' : 'POST'

      try {
        btnSave.disabled = true
        btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'
        const res = await fetch(url, { method, body: formData })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/users`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to save user account.', 'error')
      }
    })
  }
})