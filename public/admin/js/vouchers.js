document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo toàn bộ thao tác CRUD DataGrid dùng chung
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/vouchers`,
    singularLabel: 'voucher',
    pluralLabel: 'vouchers',
    deleteBtnSelector: '.btn-delete-voucher',
    duplicateBtnSelector: '.btn-duplicate-voucher',
    bulkBtnSelector: '.btn-bulk-voucher',
    exportBtnSelector: '.btn-export-vouchers',
    importFormId: 'importVouchersForm'
  })

  // 2. Tự động ẩn/hiện ô Max Discount Cap khi chọn loại giảm giá (%) hoặc ($)
  const discountTypeSelect = document.getElementById('discountType')
  const maxDiscountWrapper = document.getElementById('maxDiscountWrapper')
  if (discountTypeSelect && maxDiscountWrapper) {
    discountTypeSelect.addEventListener('change', () => {
      if (discountTypeSelect.value === 'percent') {
        maxDiscountWrapper.classList.remove('d-none')
      } else {
        maxDiscountWrapper.classList.add('d-none')
      }
    })
  }

  // 3. Nút sinh mã ngẫu nhiên nhanh trên trang create.pug
  const btnGenCode = document.getElementById('btnGenerateVoucherCode')
  const codeInput = document.getElementById('code')
  if (btnGenCode && codeInput) {
    btnGenCode.addEventListener('click', () => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      let rand = 'PROMO'
      for (let i = 0; i < 4; i++) {
        rand += chars.charAt(Math.floor(Math.random() * chars.length))
      }
      codeInput.value = rand
    })
  }

  // 4. Submit form Thêm mới & Cập nhật Voucher (/create và /edit/:id)
  const voucherForm = document.getElementById('voucherForm')
  if (voucherForm) {
    voucherForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const mode = voucherForm.dataset.mode
      const voucherId = voucherForm.dataset.voucherId
      const btnSave = document.getElementById('btnSaveVoucher')
      const originalHtml = btnSave.innerHTML

      const payload = {
        code: document.getElementById('code').value.trim().toUpperCase(),
        title: document.getElementById('title').value.trim(),
        discountType: document.getElementById('discountType').value,
        discountValue: document.getElementById('discountValue').value,
        maxDiscount: document.getElementById('maxDiscount')
          ? document.getElementById('maxDiscount').value
          : '',
        minOrderValue: document.getElementById('minOrderValue').value,
        stock: document.getElementById('stock').value,
        status: document.getElementById('status').value,
        startDate: document.getElementById('startDate').value,
        endDate: document.getElementById('endDate').value
      }

      const url =
        mode === 'edit'
          ? `${PREFIX_ADMIN}/vouchers/edit/${voucherId}`
          : `${PREFIX_ADMIN}/vouchers/create`
      const method = mode === 'edit' ? 'PATCH' : 'POST'

      try {
        btnSave.disabled = true
        btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'

        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/vouchers`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to save voucher.', 'error')
      }
    })
  }
})