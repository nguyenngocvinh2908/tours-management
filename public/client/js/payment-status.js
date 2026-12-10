document.addEventListener('DOMContentLoaded', () => {
  // 1. Lấy container chính chứa thông tin đơn hàng từ thuộc tính data-* trên success.pug
  const container = document.querySelector('#orderContainer')
  if (!container) return

  const orderCode = container.dataset.orderCode
  const expireAtStr = container.dataset.expireAt
  const paymentStatus = container.dataset.paymentStatus

  // Chỉ chạy đếm ngược và kiểm tra thanh toán nếu đơn hàng chưa thanh toán (unpaid)
  if (paymentStatus === 'paid' || !expireAtStr) return

  const timerElement = document.querySelector('#countdownTimer')
  const expireTime = new Date(expireAtStr).getTime()

  // Hàm chuyển hướng sang trang báo lỗi (/checkout/error) khi đơn hàng hết hạn
  const redirectToExpiredError = () => {
    const errorMessage = encodeURIComponent(
      `Payment time for order #${orderCode} has expired. Please place your booking again.`
    )
    window.location.href = `/checkout/error?message=${errorMessage}`
  }

  // Hàm render giao diện thanh toán thành công ngay trên trang (đồng bộ Dark/Light Mode)
  const renderSuccessUI = () => {
    const pendingState = document.querySelector('#pendingState')
    if (pendingState) {
      pendingState.innerHTML = `
        <div class="status-circle status-success mb-3">
          <i class="fa-solid fa-check"></i>
        </div>
        <span class="badge bg-success-subtle text-success rounded-pill px-3 py-1 mb-2">Confirmed</span>
        <h3 class="fw-bold mb-2">Payment Successful!</h3>
        <p class="text-muted small mb-0">
          Your booking <strong class="text-primary">#${orderCode}</strong> has been confirmed.
        </p>
      `
    }
  }

  // 2. XỬ LÝ ĐỒNG HỒ ĐẾM NGƯỢC (Cập nhật mỗi 1 giây)
  const updateCountdown = () => {
    const now = Date.now()
    const distance = expireTime - now

    // Khi đồng hồ chạm 00:00 -> Dừng cả 2 vòng lặp và chuyển thẳng sang trang /checkout/error
    if (distance <= 0) {
      clearInterval(timerInterval)
      clearInterval(pollingInterval)
      if (timerElement) {
        timerElement.textContent = '00:00'
      }
      redirectToExpiredError()
      return
    }

    // Tính phút và giây còn lại, thêm số 0 phía trước nếu nhỏ hơn 10
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60))
    const seconds = Math.floor((distance % (1000 * 60)) / 1000)

    const formattedMin = minutes < 10 ? `0${minutes}` : minutes
    const formattedSec = seconds < 10 ? `0${seconds}` : seconds

    if (timerElement) {
      timerElement.textContent = `${formattedMin}:${formattedSec}`
    }
  }

  // Chạy ngay lập tức 1 lần khi vừa tải trang để không bị trễ 1 giây đầu
  updateCountdown()
  const timerInterval = setInterval(updateCountdown, 1000)

  // 3. POLLING KIỂM TRA TRẠNG THÁI THANH TOÁN TỰ ĐỘNG (Mỗi 3 giây gọi API 1 lần)
  const pollingInterval = setInterval(async () => {
    try {
      const response = await fetch(`/checkout/check-status/${orderCode}`)
      const data = await response.json()

      // Trường hợp 1: Khách đã chuyển khoản thành công -> Dừng polling và hiển thị giao diện Paid
      if (data.code === 200 && data.paymentStatus === 'paid') {
        clearInterval(timerInterval)
        clearInterval(pollingInterval)
        renderSuccessUI()
      }
      // Trường hợp 2: Server báo đơn hàng đã hết hạn -> Chuyển sang trang /checkout/error
      else if (data.isExpired) {
        clearInterval(timerInterval)
        clearInterval(pollingInterval)
        redirectToExpiredError()
      }
    } catch (error) {
      console.error('Check payment status error:', error)
    }
  }, 3000)
})
