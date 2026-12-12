// ==========================================================================
// ADMIN SWEETALERT2 HELPERS (Toast, Alert Modal, Confirm Dialog)
// ==========================================================================

// 1. Thông báo góc phải màn hình (Toast)
window.showToast = (title, icon = 'success', timer = 2200) => {
  if (!window.Swal) return
  Swal.fire({
    toast: true,
    position: 'top-end',
    icon,
    title,
    showConfirmButton: false,
    timer,
    timerProgressBar: true
  })
}

// 2. Hộp thoại thông báo chi tiết (Alert Modal)
window.showAlert2 = (title, text = '', icon = 'info') => {
  if (!window.Swal) return
  return Swal.fire({
    title,
    text,
    icon,
    confirmButtonText: 'OK',
    confirmButtonColor: '#0d6efd'
  })
}

// 3. Hộp thoại xác nhận hành động nguy hiểm (Xóa 1 / Xóa nhiều / Khóa tài khoản)
window.showConfirm = async (
  title = 'Are you sure?',
  text = 'This action cannot be undone.',
  confirmButtonText = 'Yes, proceed',
  confirmButtonColor = '#dc3545'
) => {
  if (!window.Swal) return false
  const result = await Swal.fire({
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor,
    cancelButtonColor: '#64748b',
    confirmButtonText,
    cancelButtonText: 'Cancel',
    reverseButtons: true
  })
  return result.isConfirmed
}