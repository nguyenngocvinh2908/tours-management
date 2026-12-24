document.addEventListener('DOMContentLoaded', () => {
  // 1. Xử Lý Form Đăng Kí
  const formRegister = document.querySelector('#form-register')
  if (formRegister) {
    formRegister.addEventListener('submit', async (e) => {
      e.preventDefault()

      const fullName = formRegister.querySelector('[name="fullName"]').value
      const email = formRegister.querySelector('[name="email"]').value
      const phone = formRegister.querySelector('[name="phone"]').value
      const password = formRegister.querySelector('[name="password"]').value

      try {
        const response = await fetch('/user/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ fullName, email, phone, password })
        })

        const data = await response.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || '/user/login'
          }, 1500)
        } else if (data.code === 400) {
          showToast(data.message, 'info')
        } else {
          showAlert2('Error', data.message)
        }
      } catch {
        showAlert2('System Error', 'Unable to connect to the server; please try again later!')
      }
    })
  }

  // 2. Xử Lý Form Đăng Nhập
  const formLogin = document.querySelector('#form-login')
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault()

      const email = formLogin.querySelector('[name="email"]').value
      const password = formLogin.querySelector('[name="password"]').value

      try {
        const response = await fetch('/user/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email, password })
        })

        const data = await response.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || '/tours'
          }, 1500)
        } else if (data.code === 400 || data.code === 403) {
          showToast(data.message, 'info')
        } else {
          showAlert2('Error', data.message)
        }
      } catch {
        showAlert2('System Error', 'Unable to connect to the server; please try again later!')
      }
    })
  }

  // 3. Xử Lý Form Quên Mật Khẩu
  const formForgot = document.querySelector('#form-forgot-password')
  if (formForgot) {
    formForgot.addEventListener('submit', async (e) => {
      e.preventDefault()

      const email = formForgot.querySelector('[name="email"]').value
      const submitBtn = formForgot.querySelector('button[type="submit"]')
      if (submitBtn) submitBtn.disabled = true

      try {
        const response = await fetch('/user/forgot-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email })
        })

        const data = await response.json()
        if (data.code === 200) {
          showToast(data.message)
          formForgot.reset()
        } else if (data.code === 400) {
          showToast(data.message, 'info')
        } else {
          showAlert2('Error', data.message)
        }
      } catch {
        showAlert2('System Error', 'Unable to connect to the server; please try again later!')
      } finally {
        if (submitBtn) submitBtn.disabled = false
      }
    })
  }

  // 4. Xử Lý Form Đặt Lại Mật Khẩu
  const formReset = document.querySelector('#form-reset-password')
  if (formReset) {
    formReset.addEventListener('submit', async (e) => {
      e.preventDefault()

      const token = formReset.querySelector('[name="token"]').value
      const password = formReset.querySelector('[name="password"]').value
      const confirmPassword = formReset.querySelector('[name="confirmPassword"]').value
      const submitBtn = formReset.querySelector('button[type="submit"]')
      if (submitBtn) submitBtn.disabled = true

      try {
        const response = await fetch('/user/reset-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ token, password, confirmPassword })
        })

        const data = await response.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || '/user/login'
          }, 1500)
        } else if (data.code === 400) {
          showToast(data.message, 'info')
        } else {
          showAlert2('Error', data.message)
        }
      } catch {
        showAlert2('System Error', 'Unable to connect to the server; please try again later!')
      } finally {
        if (submitBtn) submitBtn.disabled = false
      }
    })
  }
})