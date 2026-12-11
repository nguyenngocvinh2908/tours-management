document.addEventListener('DOMContentLoaded', () => {
  // 1. Tự động gắn class .active cho tab khớp với tham số ?status= trên URL
  const urlParams = new URLSearchParams(window.location.search)
  const currentStatus = urlParams.get('status') || 'all'
  const tabLinks = document.querySelectorAll('.order-filter-tabs .filter-tab-btn')

  tabLinks.forEach((link) => {
    const linkStatus = new URL(link.href).searchParams.get('status') || 'all'
    link.classList.toggle('active', linkStatus === currentStatus)
  })
  
  // Bắt sự kiện bấm nút "Cancel Booking" trên từng thẻ đơn hàng
  const cancelButtons = document.querySelectorAll('.btn-cancel-order')

  cancelButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const orderCode = btn.dataset.orderCode
      if (!orderCode) return

      // Hiển thị hộp thoại xác nhận SweetAlert2 có sẵn trong alert.js
      const isConfirmed = await showConfirm(
        'Cancel this booking?',
        `Are you sure you want to cancel booking #${orderCode}? This action cannot be undone.`
      )
      if (!isConfirmed) return

      try {
        btn.disabled = true
        const response = await fetch(`/user/orders/cancel/${orderCode}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          }
        })

        const data = await response.json()
        if (data.code === 200) {
          showToast(data.message || 'Booking cancelled successfully!')
          // Reload lại trang sau 800ms để cập nhật trạng thái badge và nút bấm
          setTimeout(() => {
            window.location.reload()
          }, 800)
        } else {
          btn.disabled = false
          showAlert2('Cannot Cancel', data.message || 'Unable to cancel this booking.', 'warning')
        }
      } catch (error) {
        btn.disabled = false
        console.error('Cancel order error:', error)
        showAlert2('Server Error', 'An error occurred; please try again!', 'error')
      }
    })
  })
})