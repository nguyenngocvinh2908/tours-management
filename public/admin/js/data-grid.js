document.addEventListener('DOMContentLoaded', () => {
  // 0. KHÔI PHỤC & CHUYỂN ĐỔI DARK / LIGHT MODE CHO ADMIN
  const btnTheme = document.getElementById('btnAdminTheme')
  const themeIcon = document.getElementById('adminThemeIcon')
  const applyAdminTheme = (isDark) => {
    document.body.classList.toggle('admin-dark', isDark)
    if (themeIcon) {
      themeIcon.className = isDark ? 'fa-solid fa-sun text-warning' : 'fa-solid fa-moon'
    }
  }
  applyAdminTheme(localStorage.getItem('admin_dark_mode') === 'true')
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const nextDark = !document.body.classList.contains('admin-dark')
      localStorage.setItem('admin_dark_mode', nextDark)
      applyAdminTheme(nextDark)
    })
  }
  // 1. TOGGLE SIDEBAR TRÊN TOPBAR
  const btnToggleSidebar = document.getElementById('btnToggleSidebar')
  const adminSidebar = document.getElementById('adminSidebar')
  if (btnToggleSidebar && adminSidebar) {
    btnToggleSidebar.addEventListener('click', () => {
      adminSidebar.classList.toggle('collapsed')
    })
  }

  // 2. HỆ THỐNG PHÍM TẮT CRUD TOÀN CỤC (Alt + N / S / F / D / H)
  document.addEventListener('keydown', (e) => {
    if (!e.altKey) return
    const key = e.key.toLowerCase()

    // Alt + N: Mở trang Thêm mới (nút có attribute data-shortcut="create")
    if (key === 'n') {
      const btnCreate = document.querySelector('[data-shortcut="create"]')
      if (btnCreate) {
        e.preventDefault()
        btnCreate.click()
      }
    }

    // Alt + S: Lưu form hiện tại (form có attribute data-shortcut="save" hoặc nút submit chính)
    if (key === 's') {
      const btnSave = document.querySelector('[data-shortcut="save"]')
      if (btnSave) {
        e.preventDefault()
        btnSave.click()
      }
    }

    // Alt + F: Focus ngay vào ô tìm kiếm (input có attribute data-shortcut="search")
    if (key === 'f') {
      const searchInput = document.querySelector('[data-shortcut="search"]')
      if (searchInput) {
        e.preventDefault()
        searchInput.focus()
        searchInput.select()
      }
    }

    // Alt + D: Xóa các bản ghi đang chọn từ checkbox (nút có attribute data-shortcut="delete-multi")
    if (key === 'd') {
      const btnDeleteMulti = document.querySelector('[data-shortcut="delete-multi"]')
      if (btnDeleteMulti && !btnDeleteMulti.disabled) {
        e.preventDefault()
        btnDeleteMulti.click()
      }
    }

    // Alt + H: Mở / đóng Modal hướng dẫn phím tắt
    if (key === 'h') {
      const helpModalEl = document.getElementById('shortcutsHelpModal')
      if (helpModalEl && window.bootstrap) {
        e.preventDefault()
        const modal = bootstrap.Modal.getOrCreateInstance(helpModalEl)
        modal.toggle()
      }
    }
  })

  // 3. QUẢN LÝ CHECKBOX CHỌN NHIỀU & BULK ACTION BAR
  const dataTable = document.querySelector('[data-admin-grid]')
  if (dataTable) {
    const checkAll = dataTable.querySelector('input[name="checkall"]')
    const rowCheckboxes = () => Array.from(dataTable.querySelectorAll('input[name="id"]'))
    const bulkBar = document.querySelector('.bulk-action-bar')
    const selectedCountEl = document.querySelector('[data-selected-count]')

    const syncBulkBar = () => {
      const boxes = rowCheckboxes()
      const checkedBoxes = boxes.filter((cb) => cb.checked)
      if (checkAll && boxes.length > 0) {
        checkAll.checked = checkedBoxes.length === boxes.length
        checkAll.indeterminate = checkedBoxes.length > 0 && checkedBoxes.length < boxes.length
      }
      if (bulkBar) {
        bulkBar.classList.toggle('show', checkedBoxes.length > 0)
      }
      if (selectedCountEl) {
        selectedCountEl.textContent = checkedBoxes.length
      }
    }

    if (checkAll) {
      checkAll.addEventListener('change', () => {
        rowCheckboxes().forEach((cb) => {
          cb.checked = checkAll.checked
        })
        syncBulkBar()
      })
    }

    dataTable.addEventListener('change', (e) => {
      if (e.target && e.target.name === 'id') {
        syncBulkBar()
      }
    })
  }

  // 4. CẤU HÌNH ẨN / HIỆN CỘT CỦA TABLE (Lưu trạng thái vào localStorage)
  const colToggleMenu = document.querySelector('[data-column-toggles]')
  if (colToggleMenu && dataTable) {
    const storageKey = `admin_cols_${colToggleMenu.dataset.columnToggles || 'default'}`
    let hiddenCols = []
    try {
      hiddenCols = JSON.parse(localStorage.getItem(storageKey) || '[]')
    } catch {
      hiddenCols = []
    }

    const applyColumnVisibility = () => {
      const checkboxes = colToggleMenu.querySelectorAll('input[type="checkbox"][data-col]')
      checkboxes.forEach((cb) => {
        const colName = cb.dataset.col
        const isHidden = hiddenCols.includes(colName)
        cb.checked = !isHidden
        dataTable.querySelectorAll(`[data-col="${colName}"]`).forEach((cell) => {
          cell.style.display = isHidden ? 'none' : ''
        })
      })
    }

    applyColumnVisibility()

    colToggleMenu.addEventListener('change', (e) => {
      const cb = e.target
      if (!cb || !cb.dataset.col) return
      const colName = cb.dataset.col
      if (cb.checked) {
        hiddenCols = hiddenCols.filter((c) => c !== colName)
      } else if (!hiddenCols.includes(colName)) {
        hiddenCols.push(colName)
      }
      localStorage.setItem(storageKey, JSON.stringify(hiddenCols))
      applyColumnVisibility()
    })
  }
})

// ==========================================================================
// HÀM KHỞI TẠO CRUD DATAGRID DÙNG CHUNG CHO TOÀN BỘ MODULE ADMIN
// (Phân trang limit, Xóa 1, Sao chép 1, Thao tác hàng loạt, Export, Import)
// ==========================================================================
window.initAdminCrudGrid = (options) => {
  const {
    baseUrl,
    singularLabel = 'item',
    pluralLabel = 'items',
    deleteBtnSelector,
    duplicateBtnSelector,
    bulkBtnSelector,
    exportBtnSelector,
    importFormId
  } = options

  // 1. Thay đổi số lượng bản ghi mỗi trang (10 / 15 / 25 / 50)
  const selectPageLimit = document.getElementById('selectPageLimit')
  if (selectPageLimit) {
    selectPageLimit.addEventListener('change', () => {
      const url = new URL(window.location.href)
      url.searchParams.set('limit', selectPageLimit.value)
      url.searchParams.set('page', '1')
      window.location.href = url.toString()
    })
  }

  // 2. Xóa mềm 1 bản ghi (Dùng chung cho cả bảng index.pug lẫn trang detail.pug)
  if (deleteBtnSelector) {
    document.querySelectorAll(deleteBtnSelector).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id
        const title = btn.dataset.title || `this ${singularLabel}`
        const confirmed = await showConfirm(
          `Delete ${singularLabel.charAt(0).toUpperCase() + singularLabel.slice(1)}?`,
          `Are you sure you want to delete "${title}"?`,
          'Yes, Delete'
        )
        if (!confirmed) return

        const res = await fetch(`${baseUrl}/delete/${id}`, { method: 'DELETE' })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = baseUrl
          }, 600)
        } else {
          showAlert2('Error', data.message, 'error')
        }
      })
    })
  }

  // 3. Sao chép (Duplicate) 1 bản ghi (Dùng chung cho cả index.pug và detail.pug)
  if (duplicateBtnSelector) {
    document.querySelectorAll(duplicateBtnSelector).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id
        const res = await fetch(`${baseUrl}/duplicate/${id}`, { method: 'POST' })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => {
            window.location.href = baseUrl
          }, 600)
        } else {
          showAlert2('Error', data.message, 'error')
        }
      })
    })
  }

  // 4. Thao tác hàng loạt qua Checkbox (Xóa nhiều, Sao chép nhiều, Đổi trạng thái nhiều)
  if (bulkBtnSelector) {
    document.querySelectorAll(bulkBtnSelector).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.action
        const checkedIds = Array.from(document.querySelectorAll('input[name="id"]:checked')).map(
          (cb) => cb.value
        )

        if (checkedIds.length === 0) {
          return showAlert2('No Selection', `Please select at least one ${singularLabel} first.`, 'warning')
        }

        if (action === 'delete-all') {
          const confirmed = await showConfirm(
            `Delete ${checkedIds.length} Selected ${pluralLabel}?`,
            `Selected ${pluralLabel} will be moved to trash.`,
            'Delete All'
          )
          if (!confirmed) return
        }

        const res = await fetch(`${baseUrl}/change-multi`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: action, ids: checkedIds })
        })
        const data = await res.json()
        if (data.code === 200) {
          showToast(data.message)
          setTimeout(() => window.location.reload(), 650)
        } else {
          showAlert2('Error', data.message, 'error')
        }
      })
    })
  }

  // 5. Export dữ liệu (Excel / JSON / XML - Xuất các dòng đang chọn hoặc toàn bộ)
  if (exportBtnSelector) {
    document.querySelectorAll(exportBtnSelector).forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        const format = btn.dataset.format || 'xlsx'
        const checkedIds = Array.from(document.querySelectorAll('input[name="id"]:checked')).map(
          (cb) => cb.value
        )
        const query = checkedIds.length > 0 ? `&ids=${checkedIds.join(',')}` : ''
        window.location.href = `${baseUrl}/export?format=${format}${query}`
      })
    })
  }

  // 6. Import dữ liệu từ file Excel / JSON / XML
  if (importFormId) {
    const importForm = document.getElementById(importFormId)
    if (importForm) {
      importForm.addEventListener('submit', async (e) => {
        e.preventDefault()
        const fileInput = importForm.querySelector('input[type="file"]')
        const btnSubmit = importForm.querySelector('button[type="submit"]')
        if (!fileInput || !fileInput.files || !fileInput.files[0]) return

        const formData = new FormData()
        formData.append('file', fileInput.files[0])

        try {
          if (btnSubmit) btnSubmit.disabled = true
          const res = await fetch(`${baseUrl}/import`, {
            method: 'POST',
            body: formData
          })
          const data = await res.json()
          if (data.code === 200) {
            showToast(data.message)
            setTimeout(() => window.location.reload(), 700)
          } else {
            if (btnSubmit) btnSubmit.disabled = false
            showAlert2('Import Failed', data.message, 'error')
          }
        } catch {
          if (btnSubmit) btnSubmit.disabled = false
          showAlert2('Error', 'Error uploading import file.', 'error')
        }
      })
    }
  }
}

// Chặn trình duyệt hiển thị lại trang Admin từ bộ nhớ đệm (bfcache) khi bấm nút Back sau khi Sign Out
window.addEventListener('pageshow', function (event) {
  if (event.persisted) {
    window.location.reload()
  }
})