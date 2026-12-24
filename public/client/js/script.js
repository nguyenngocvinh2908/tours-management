const inputSearch = document.querySelector("[input-search]")
if (inputSearch) {
  const boxSuggest = document.querySelector("[box-suggest]")
  const innerList = boxSuggest.querySelector(".inner-list")
  let debounceTimer = null

  inputSearch.addEventListener("keyup", (e) => {
    const keyword = e.target.value.trim()
    clearTimeout(debounceTimer)

    if (!keyword.length) {
      boxSuggest.classList.add("d-none")
      return
    }

    debounceTimer = setTimeout(async () => {
      try {
        const res = await fetch(`/search/suggest?keyword=${encodeURIComponent(keyword)}`)
        const data = await res.json()

        if (data.code === 200 && data.tourRecords.length > 0) {
          const htmls = data.tourRecords.map((item) => `
            <a href="/tours/detail/${item.slug}" class="d-flex align-items-center gap-2 p-2 text-decoration-none border-bottom text-dark hover-bg-light">
              <img src="${item.image || "https://picsum.photos/60/40"}" style="width: 50px; height: 35px; object-fit: cover; border-radius: 4px;" />
              <div class="overflow-hidden">
                <div class="fw-bold small text-truncate" style="max-width: 200px;">${item.title}</div>
                <div class="text-danger small fw-bold">$${Number(item.price_special || 0).toLocaleString("en-US")}</div>
              </div>
            </a>
          `)
          innerList.innerHTML = htmls.join("")
        } else {
          innerList.innerHTML = `<div class="p-2 text-muted small text-center">Not Found</div>`
        }
        boxSuggest.classList.remove("d-none")
      } catch {
        boxSuggest.classList.add("d-none")
      }
    }, 200)
  })

  document.addEventListener("click", (e) => {
    if (!inputSearch.contains(e.target) && !boxSuggest.contains(e.target)) {
      boxSuggest.classList.add("d-none")
    }
  })
}