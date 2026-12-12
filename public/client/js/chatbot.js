document.addEventListener("DOMContentLoaded", () => {
  // Lấy các phần tử DOM hiện có trong chatbot.pug
  const toggleBtn = document.getElementById("ai-chatbot-toggle")
  const closeBtn = document.getElementById("ai-chatbot-close")
  const chatBox = document.getElementById("ai-chatbot-box")
  const chatForm = document.getElementById("ai-chatbot-form")
  const chatInput = document.getElementById("ai-chatbot-input")
  const sendBtn = document.getElementById("ai-chatbot-send")
  const messagesBox = document.getElementById("ai-chatbot-messages")
  const suggestBtns = document.querySelectorAll(".ai-suggest-btn")

  // Thoát sớm nếu trang không nhúng widget chatbot
  if (!toggleBtn || !chatBox || !chatForm) return

  // Khóa lưu lịch sử hội thoại trong sessionStorage
  const STORAGE_KEY = "tours_ai_chat_history"
  let chatHistory = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]")

  // Chuyển đổi cú pháp Markdown (link, chữ đậm, xuống dòng) sang HTML an toàn
  function formatBotText(text) {
    let escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")

    escaped = escaped.replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2">$1</a>'
    )
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    escaped = escaped.replace(/\n/g, "<br>")
    return escaped
  }

  // Tạo bong bóng tin nhắn và lưu vào sessionStorage
  function appendMessage(role, text, save = true) {
    const msgDiv = document.createElement("div")
    msgDiv.className = `ai-msg ${role === "user" ? "ai-msg-user" : "ai-msg-bot"}`

    const bubble = document.createElement("div")
    bubble.className = "ai-msg-bubble"

    if (role === "user") {
      bubble.textContent = text
    } else {
      bubble.innerHTML = formatBotText(text)
    }

    msgDiv.appendChild(bubble)
    messagesBox.appendChild(msgDiv)
    messagesBox.scrollTop = messagesBox.scrollHeight

    if (save) {
      chatHistory.push({ role, text })
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory))
    }
  }

  // Khôi phục lịch sử hội thoại cũ khi chuyển trang
  if (chatHistory.length > 0) {
    chatHistory.forEach((item) => appendMessage(item.role, item.text, false))
  }

  // Bật/tắt khung chat khi nhấn nút bong bóng
  toggleBtn.addEventListener("click", () => {
    chatBox.classList.toggle("active")
    if (chatBox.classList.contains("active")) {
      chatInput.focus()
      messagesBox.scrollTop = messagesBox.scrollHeight
    }
  })

  // Đóng khung chat khi nhấn nút X
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      chatBox.classList.remove("active")
    })
  }

  // Gửi câu hỏi lên API /api/chatbot/ask và hiển thị câu trả lời
  async function sendMessage(text) {
    const trimmed = text.trim()
    if (!trimmed) return

    appendMessage("user", trimmed, true)
    chatInput.value = ""
    chatInput.disabled = true
    sendBtn.disabled = true

    const typingDiv = document.createElement("div")
    typingDiv.className = "ai-msg ai-msg-bot"
    typingDiv.innerHTML = `<div class="ai-msg-bubble text-muted"><em>AI Assistant is finding the best tours...</em></div>`
    messagesBox.appendChild(typingDiv)
    messagesBox.scrollTop = messagesBox.scrollHeight

    try {
      const response = await fetch("/api/chatbot/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: chatHistory.slice(0, -1),
        }),
      })

      const data = await response.json()
      messagesBox.removeChild(typingDiv)

      if (data.code === 200 && data.reply) {
        appendMessage("model", data.reply, true)
      } else {
        appendMessage("model", data.message || "Sorry, I couldn't process your request right now.", false)
      }
    } catch (err) {
      messagesBox.removeChild(typingDiv)
      appendMessage("model", "Network error. Please check your connection and try again!", false)
    } finally {
      chatInput.disabled = false
      sendBtn.disabled = false
      chatInput.focus()
    }
  }

  // Chặn hành vi reload trang (/?) của form và gọi hàm gửi tin nhắn
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault()
    sendMessage(chatInput.value)
  })

  // Gắn sự kiện click cho các nút gợi ý nhanh
  suggestBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-prompt")
      if (prompt) sendMessage(prompt)
    })
  })
})