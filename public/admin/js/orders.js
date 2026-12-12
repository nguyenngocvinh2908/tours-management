document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo toàn bộ thao tác DataGrid dùng chung (Limit, Delete 1, Bulk Action, Export)
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/orders`,
    singularLabel: 'booking',
    pluralLabel: 'bookings',
    deleteBtnSelector: '.btn-delete-order',
    bulkBtnSelector: '.btn-bulk-order',
    exportBtnSelector: '.btn-export-orders'
  })

  // 2. Duyệt nhanh trạng thái đơn (Confirm) trên index.pug và detail.pug
  document.querySelectorAll('.btn-quick-order-status').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id
      const status = btn.dataset.status
      const res = await fetch(`${PREFIX_ADMIN}/orders/change-status/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      })
      const data = await res.json()
      if (data.code === 200) {
        showToast(data.message)
        setTimeout(() => window.location.reload(), 600)
      } else {
        showAlert2('Error', data.message, 'error')
      }
    })
  })

  // 3. Xác nhận nhanh đã thanh toán (Mark as Paid) trên detail.pug
  document.querySelectorAll('.btn-quick-order-payment').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id
      const paymentStatus = btn.dataset.payment
      const res = await fetch(`${PREFIX_ADMIN}/orders/change-status/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus })
      })
      const data = await res.json()
      if (data.code === 200) {
        showToast(data.message)
        setTimeout(() => window.location.reload(), 600)
      } else {
        showAlert2('Error', data.message, 'error')
      }
    })
  })

  // 4. Submit form cập nhật Đơn hàng (/admin/orders/edit/:id)
  const orderForm = document.getElementById('orderForm')
  if (orderForm) {
    orderForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const orderId = orderForm.dataset.orderId
      const btnSave = document.getElementById('btnSaveOrder')
      const originalHtml = btnSave.innerHTML

      const payload = {
        status: document.getElementById('status').value,
        paymentStatus: document.getElementById('paymentStatus').value,
        paymentMethod: document.getElementById('paymentMethod').value,
        fullName: document.getElementById('fullName').value.trim(),
        phone: document.getElementById('phone').value.trim(),
        email: document.getElementById('email').value.trim(),
        address: document.getElementById('address').value.trim(),
        note: document.getElementById('note').value.trim()
      }

      try {
        btnSave.disabled = true
        btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'

        const res = await fetch(`${PREFIX_ADMIN}/orders/edit/${orderId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/orders/detail/${orderId}`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to update booking order.', 'error')
      }
    })
  }
})