document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('adminLoginForm')
  if (!loginForm) return

  const errorBox = document.getElementById('adminLoginError')
  const btnLogin = document.getElementById('btnAdminLogin')

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (errorBox) errorBox.classList.add('d-none')

    const email = document.getElementById('email').value.trim()
    const password = document.getElementById('password').value.trim()
    const originalHtml = btnLogin.innerHTML

    try {
      btnLogin.disabled = true
      btnLogin.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...'

      const res = await fetch('/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = await res.json()

      if (data.code === 200) {
        if (typeof window.showToast === 'function') {
          window.showToast(data.message || 'Signed in successfully!')
        }
        setTimeout(() => {
          window.location.href = data.redirectUrl || '/admin/dashboard'
        }, 650)
      } else {
        btnLogin.disabled = false
        btnLogin.innerHTML = originalHtml
        const msg = data.message || 'Invalid email or password.'
        if (errorBox) {
          errorBox.textContent = msg
          errorBox.classList.remove('d-none')
        }
        if (typeof window.showAlert2 === 'function') {
          window.showAlert2('Sign In Failed', msg, 'error')
        }
      }
    } catch (err) {
      btnLogin.disabled = false
      btnLogin.innerHTML = originalHtml
      const msg = 'Unable to connect to server.'
      if (errorBox) {
        errorBox.textContent = msg
        errorBox.classList.remove('d-none')
      }
      if (typeof window.showAlert2 === 'function') {
        window.showAlert2('Error', msg, 'error')
      }
    }
  })
})