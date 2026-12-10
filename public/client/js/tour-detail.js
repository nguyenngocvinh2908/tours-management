// 1. IMAGE GALLERY SWITCHER
const mainTourImage = document.querySelector('#mainTourImage')
const thumbButtons = document.querySelectorAll('.detail-thumb-btn')

if (mainTourImage && thumbButtons.length > 0) {
  thumbButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const newSrc = btn.dataset.src
      if (!newSrc) return

      mainTourImage.src = newSrc
      thumbButtons.forEach((item) => item.classList.remove('active'))
      btn.classList.add('active')
    })
  })
}

// 2. QUANTITY STEPPER & LIVE TOTAL PRICE (USD)
const formAddToCart = document.querySelector('#form-add-to-cart')
if (formAddToCart) {
  const unitPrice = Number(formAddToCart.dataset.unitPrice) || 0
  const maxStock = Number(formAddToCart.dataset.maxStock) || 1

  const qtyInput = document.querySelector('#tourQuantity')
  const btnDecrease = document.querySelector('#btnDecreaseQty')
  const btnIncrease = document.querySelector('#btnIncreaseQty')
  const totalPriceEl = document.querySelector('#bookingTotalPrice')

  const updateTotalDisplay = (qty) => {
    if (totalPriceEl) {
      const total = unitPrice * qty
      totalPriceEl.textContent = `$${total.toLocaleString('en-US')}`
    }
  }

  if (btnDecrease && qtyInput) {
    btnDecrease.addEventListener('click', () => {
      let current = parseInt(qtyInput.value) || 1
      if (current > 1) {
        current -= 1
        qtyInput.value = current
        updateTotalDisplay(current)
      }
    })
  }

  if (btnIncrease && qtyInput) {
    btnIncrease.addEventListener('click', () => {
      let current = parseInt(qtyInput.value) || 1
      if (current < maxStock) {
        current += 1
        qtyInput.value = current
        updateTotalDisplay(current)
      } else {
        showToast(`Maximum ${maxStock} spots available!`, 'warning', 1800)
      }
    })
  }
}