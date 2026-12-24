document.addEventListener("DOMContentLoaded", () => {
  const toggleBtn = document.getElementById("ai-chatbot-toggle");
  const closeBtn = document.getElementById("ai-chatbot-close");
  const chatBox = document.getElementById("ai-chatbot-box");
  const chatForm = document.getElementById("ai-chatbot-form");
  const chatInput = document.getElementById("ai-chatbot-input");
  const sendBtn = document.getElementById("ai-chatbot-send");
  const ocrBtn = document.getElementById("ai-chatbot-ocr-btn");
  const ocrInput = document.getElementById("ai-chatbot-ocr-input");
  const messagesBox = document.getElementById("ai-chatbot-messages");
  const suggestBtns = document.querySelectorAll(".ai-suggest-btn");

  if (!toggleBtn || !chatBox || !chatForm) return;

  function getCurrentLang() {
    const match = document.cookie.match(/(?:^|;\s*)lang=(vi|en)(?:;|$)/i);
    if (match && match[1]) return match[1].toLowerCase();

    const htmlLang = (document.documentElement.lang || "").toLowerCase();
    if (htmlLang.startsWith("vi")) return "vi";
    return "en";
  }

  const STORAGE_KEY = "tours_ai_chat_history";
  let chatHistory = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");

  function formatBotText(text) {
    let escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    escaped = escaped.replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2">$1</a>',
    );
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    escaped = escaped.replace(/\n/g, "<br>");
    return escaped;
  }

  function appendMessage(role, text, save = true) {
    const msgDiv = document.createElement("div");
    msgDiv.className = `ai-msg ${role === "user" ? "ai-msg-user" : "ai-msg-bot"}`;

    const bubble = document.createElement("div");
    bubble.className = "ai-msg-bubble";

    if (role === "user") {
      bubble.textContent = text;
    } else {
      bubble.innerHTML = formatBotText(text);
    }

    msgDiv.appendChild(bubble);
    messagesBox.appendChild(msgDiv);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    if (save) {
      chatHistory.push({ role, text });
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory));
    }
  }

  if (chatHistory.length > 0) {
    chatHistory.forEach((item) => appendMessage(item.role, item.text, false));
  }

  toggleBtn.addEventListener("click", () => {
    chatBox.classList.toggle("active");
    if (chatBox.classList.contains("active")) {
      chatInput.focus();
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      chatBox.classList.remove("active");
    });
  }

  function setControlsDisabled(disabled) {
    chatInput.disabled = disabled;
    sendBtn.disabled = disabled;
    if (ocrBtn) ocrBtn.disabled = disabled;
  }

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    const lang = getCurrentLang();

    appendMessage("user", trimmed, true);
    chatInput.value = "";
    setControlsDisabled(true);

    const typingText =
      lang === "vi"
        ? "Trợ lý AI đang tìm tour phù hợp..."
        : "AI Assistant is finding the best tours...";

    const typingDiv = document.createElement("div");
    typingDiv.className = "ai-msg ai-msg-bot";
    typingDiv.innerHTML = `<div class="ai-msg-bubble text-muted"><em>${typingText}</em></div>`;
    messagesBox.appendChild(typingDiv);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    try {
      const response = await fetch("/api/chatbot/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          lang,
          history: chatHistory.slice(0, -1),
        }),
      });

      const data = await response.json();
      messagesBox.removeChild(typingDiv);

      if (data.code === 200 && data.reply) {
        appendMessage("model", data.reply, true);
      } else {
        const fallbackErr =
          lang === "vi"
            ? "Xin lỗi, hiện chưa xử lý được yêu cầu của bạn."
            : "Sorry, I couldn't process your request right now.";
        appendMessage("model", data.message || fallbackErr, false);
      }
    } catch (err) {
      messagesBox.removeChild(typingDiv);
      const netErr =
        lang === "vi"
          ? "Lỗi kết nối mạng. Vui lòng kiểm tra lại kết nối và thử lại!"
          : "Network error. Please check your connection and try again!";
      appendMessage("model", netErr, false);
    } finally {
      setControlsDisabled(false);
      chatInput.focus();
    }
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(chatInput.value);
  });

  suggestBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-prompt");
      if (prompt) sendMessage(prompt);
    });
  });

  if (ocrBtn && ocrInput) {
    ocrBtn.addEventListener("click", () => ocrInput.click());

    ocrInput.addEventListener("change", async () => {
      const file = ocrInput.files?.[0];
      if (!file) return;

      const lang = getCurrentLang();
      const formData = new FormData();
      formData.append("image", file);
      formData.append("lang", lang);

      setControlsDisabled(true);

      const ocrTyping =
        lang === "vi"
          ? "Đang đọc chữ từ ảnh..."
          : "Extracting text from image...";

      const typingDiv = document.createElement("div");
      typingDiv.className = "ai-msg ai-msg-bot";
      typingDiv.innerHTML = `<div class="ai-msg-bubble text-muted"><em>${ocrTyping}</em></div>`;
      messagesBox.appendChild(typingDiv);
      messagesBox.scrollTop = messagesBox.scrollHeight;

      try {
        const response = await fetch("/api/chatbot/ocr", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        messagesBox.removeChild(typingDiv);

        if (data.code === 200 && data.text) {
          chatInput.value = data.text;
          chatInput.focus();
        } else {
          const errMsg =
            data.message ||
            (lang === "vi"
              ? "Không trích xuất được chữ từ ảnh."
              : "Could not extract text from the image.");
          appendMessage("model", errMsg, false);
        }
      } catch (err) {
        messagesBox.removeChild(typingDiv);
        const netErr =
          lang === "vi"
            ? "Lỗi kết nối khi đọc ảnh."
            : "Network error while reading image.";
        appendMessage("model", netErr, false);
      } finally {
        setControlsDisabled(false);
        ocrInput.value = "";
        chatInput.focus();
      }
    });
  }
});
