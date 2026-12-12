document.addEventListener('DOMContentLoaded', () => {
  const PREFIX_ADMIN = '/admin'

  // 1. Khởi tạo DataGrid CRUD dùng chung cho /admin/roles
  window.initAdminCrudGrid({
    baseUrl: `${PREFIX_ADMIN}/roles`,
    singularLabel: 'role',
    pluralLabel: 'roles',
    deleteBtnSelector: '.btn-delete-role',
    duplicateBtnSelector: '.btn-duplicate-role',
    bulkBtnSelector: '.btn-bulk-role',
    exportBtnSelector: '.btn-export-roles',
    importFormId: 'importRolesForm'
  })

  // 2. Submit Form Nhóm quyền (/admin/roles/create & /edit/:id)
  const roleForm = document.getElementById('roleForm')
  if (roleForm) {
    roleForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      const mode = roleForm.dataset.mode
      const roleId = roleForm.dataset.roleId
      const btnSave = document.getElementById('btnSaveRole')
      const originalHtml = btnSave.innerHTML

      const payload = {
        title: document.getElementById('title').value.trim(),
        description: document.getElementById('description').value.trim()
      }

      const url =
        mode === 'edit' ? `${PREFIX_ADMIN}/roles/edit/${roleId}` : `${PREFIX_ADMIN}/roles/create`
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
            window.location.href = data.redirectUrl || `${PREFIX_ADMIN}/roles`
          }, 650)
        } else {
          btnSave.disabled = false
          btnSave.innerHTML = originalHtml
          showAlert2('Validation Error', data.message, 'error')
        }
      } catch {
        btnSave.disabled = false
        btnSave.innerHTML = originalHtml
        showAlert2('Error', 'Unable to save role.', 'error')
      }
    })
  }

  // 3. Ma trận Phân quyền (/admin/roles/permissions)
  const matrixTable = document.getElementById('permissionsMatrixTable')
  if (matrixTable) {
    // Tick chọn tất cả quyền của 1 cột Role
    document.querySelectorAll('.perm-check-all-role').forEach((headerCb) => {
      headerCb.addEventListener('change', () => {
        const roleId = headerCb.dataset.roleId
        document
          .querySelectorAll(`.perm-checkbox[data-role-id="${roleId}"]`)
          .forEach((cb) => (cb.checked = headerCb.checked))
      })
    })

    // Lưu ma trận phân quyền
    const btnSavePerms = document.getElementById('btnSavePermissions')
    if (btnSavePerms) {
      btnSavePerms.addEventListener('click', async () => {
        const roleCols = Array.from(document.querySelectorAll('th[data-role-col]')).map(
          (th) => th.dataset.roleCol
        )
        const items = roleCols.map((roleId) => {
          const checkedKeys = Array.from(
            document.querySelectorAll(`.perm-checkbox[data-role-id="${roleId}"]:checked`)
          ).map((cb) => cb.dataset.permKey)
          return { id: Number(roleId), permissions: checkedKeys }
        })

        const originalHtml = btnSavePerms.innerHTML
        try {
          btnSavePerms.disabled = true
          btnSavePerms.innerHTML =
            '<span class="spinner-border spinner-border-sm me-2"></span>Saving...'

          const res = await fetch(`${PREFIX_ADMIN}/roles/permissions`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items })
          })
          const data = await res.json()
          btnSavePerms.disabled = false
          btnSavePerms.innerHTML = originalHtml

          if (data.code === 200) {
            showToast(data.message)
          } else {
            showAlert2('Error', data.message, 'error')
          }
        } catch {
          btnSavePerms.disabled = false
          btnSavePerms.innerHTML = originalHtml
          showAlert2('Error', 'Unable to save permissions matrix.', 'error')
        }
      })
    }
  }
})