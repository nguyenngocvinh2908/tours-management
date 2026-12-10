// 1. Xem trước (Preview) & Validate ảnh đại diện
const avatarInput = document.querySelector('#avatarInput')
const avatarPreview = document.querySelector('#avatarPreview')

if (avatarInput && avatarPreview) {
  avatarInput.addEventListener('change', (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      showAlert2('Invalid format', 'Please select only image files (JPG, PNG, WebP...)!', 'error')
      avatarInput.value = ''
      return
    }

    const maxSize = 5 * 1024 * 1024
    if (file.size > maxSize) {
      showAlert2('Ảnh quá nặng', 'Kích thước ảnh không được vượt quá 5MB!', 'warning')
      avatarInput.value = ''
      return
    }

    const previewUrl = URL.createObjectURL(file)
    avatarPreview.src = previewUrl

    avatarPreview.onload = () => {
      URL.revokeObjectURL(previewUrl)
    }
  })
}

// 2. Submit Form Cập nhật Hồ sơ bằng Fetch (FormData)
const formUpdateProfile = document.querySelector('#formUpdateProfile')
if (formUpdateProfile) {
  formUpdateProfile.addEventListener('submit', async (e) => {
    e.preventDefault()

    const submitBtn = formUpdateProfile.querySelector('button[type="submit"]')
    const originalBtnHtml = submitBtn.innerHTML

    submitBtn.disabled = true
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i>Saving...'

    try {
      const formData = new FormData(formUpdateProfile)

      const response = await fetch(formUpdateProfile.action, {
        method: 'POST',
        body: formData
      })

      const result = await response.json()
      showToast(result.message, result.status, 2000)

      if (result.status === 'success' && result.data) {
        const sidebarFullName = document.querySelector('#sidebarFullName')
        if (sidebarFullName) {
          sidebarFullName.textContent = result.data.fullName
        }

        if (result.data.avatar) {
          if (avatarPreview) avatarPreview.src = result.data.avatar
          const headerAvatar = document.querySelector('.header-user-avatar')
          if (headerAvatar) headerAvatar.src = result.data.avatar
        }

        if (avatarInput) avatarInput.value = ''
      }
    } catch (error) {
      console.error(error)
      showAlert2('Connection error', 'Unable to send the request to the server!', 'error')
    } finally {
      submitBtn.disabled = false
      submitBtn.innerHTML = originalBtnHtml
    }
  })
}

// 3. Submit Form Đổi Mật Khẩu bằng Fetch (JSON)
const formChangePassword = document.querySelector('#formChangePassword')
if (formChangePassword) {
  formChangePassword.addEventListener('submit', async (e) => {
    e.preventDefault()

    const submitBtn = formChangePassword.querySelector('button[type="submit"]')
    const originalBtnHtml = submitBtn.innerHTML
    submitBtn.disabled = true
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i>Updating...'

    try {
      const formData = new FormData(formChangePassword)
      const payload = Object.fromEntries(formData.entries())

      const response = await fetch(formChangePassword.action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      const result = await response.json()
      showToast(result.message, result.status, 2000)

      if (result.status === 'success') {
        formChangePassword.reset()
      }
    } catch (error) {
      console.error(error)
      showAlert2('Connection error', 'Unable to send the request to the server!', 'error')
    } finally {
      submitBtn.disabled = false
      submitBtn.innerHTML = originalBtnHtml
    }
  })
}