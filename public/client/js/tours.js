// 1. Đổi chế độ sắp xếp (giữ nguyên các filter hiện tại trên URL)
const sortSelect = document.querySelector('#sortSelect')
if (sortSelect) {
  sortSelect.addEventListener('change', () => {
    const url = new URL(window.location.href)
    url.searchParams.set('sort', sortSelect.value)
    url.searchParams.delete('page') // Quay về trang 1 khi đổi kiểu sắp xếp
    window.location.href = url.toString()
  })
}

// 2. Xử lý nút phân trang
const pageButtons = document.querySelectorAll('.pagination .page-link[data-page]')
if (pageButtons.length > 0) {
  pageButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page
      if (!page) return

      const url = new URL(window.location.href)
      url.searchParams.set('page', page)
      window.location.href = url.toString()
    })
  })
}