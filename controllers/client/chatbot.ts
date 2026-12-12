import dotenv from "dotenv"
dotenv.config()

import { Request, Response } from "express"
import { GoogleGenerativeAI } from "@google/generative-ai"
import Tour from "../../models/tour"
import Voucher from "../../models/voucher"
import { Op } from "sequelize"

// Kiểu dữ liệu cho từng tin nhắn trong lịch sử trò chuyện
interface ChatMessage {
  role: "user" | "model"
  text: string
}

// [POST] /api/chatbot/ask
export const askChatbot = async (req: Request, res: Response): Promise<void> => {
  try {
    // 1. Lấy câu hỏi hiện tại và lịch sử hội thoại từ client gửi lên
    const { message, history } = req.body as {
      message?: string
      history?: ChatMessage[]
    }

    if (!message || !message.trim()) {
      res.status(400).json({
        code: 400,
        message: "Please enter your question!",
      })
      return
    }

    // 2. Kiểm tra khóa API Gemini trong biến môi trường
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      console.error("Chatbot Error: Missing GEMINI_API_KEY in .env")
      res.status(500).json({
        code: 500,
        message: "Server error: GEMINI_API_KEY is missing.",
      })
      return
    }

    const genAI = new GoogleGenerativeAI(apiKey)

    // 3. Truy vấn danh sách Tour đang hoạt động (status: "active", deleted: false, stock > 0)
    const activeTours = await Tour.findAll({
      where: {
        deleted: false,
        status: "active",
        stock: { [Op.gt]: 0 },
      },
      order: [["position", "ASC"]],
      limit: 30,
      raw: true,
    })

    // 4. Truy vấn danh sách Voucher đang hoạt động (status: 1 là TINYINT, stock > 0, còn hạn hoặc không giới hạn ngày)
    const now = new Date()
    const activeVouchers = await Voucher.findAll({
      where: {
        status: 1,
        stock: { [Op.gt]: 0 },
        [Op.and]: [
          {
            [Op.or]: [
              { startDate: null },
              { startDate: { [Op.lte]: now } },
            ],
          },
          {
            [Op.or]: [
              { endDate: null },
              { endDate: { [Op.gte]: now } },
            ],
          },
        ],
      },
      limit: 10,
      raw: true,
    })

    // Hàm định dạng tiền tệ Đô la Mỹ ($ USD)
    const formatUSD = (val: number) =>
      `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

    // 5. Biên dịch dữ liệu Tour từ MySQL thành văn bản ngữ cảnh cho AI
    const toursContext = activeTours.length > 0
      ? activeTours.map((t: any, idx: number) => {
          const basePrice = Number(t.price) || 0
          const discount = Number(t.discount) || 0
          const finalPrice = basePrice * (1 - discount / 100)
          const startDate = t.timeStart
            ? new Date(t.timeStart).toLocaleDateString("en-US")
            : "Contact us"

          return `${idx + 1}. [${t.code || "TOUR"}] ${t.title} | Original Price: ${formatUSD(basePrice)} | Discount: ${discount}% -> Final Price: ${formatUSD(finalPrice)} | Available Seats: ${t.stock} | Departure: ${startDate} | Detail Link: /tours/detail/${t.slug}`
        }).join("\n")
      : "No active tours are currently available."

    // 6. Biên dịch dữ liệu Voucher từ MySQL thành văn bản khuyến mãi
    const vouchersContext = activeVouchers.length > 0
      ? activeVouchers.map((v: any) => {
          const desc = v.discountType === "percent"
            ? `${v.discountValue}% OFF`
            : `${formatUSD(Number(v.discountValue))} OFF`
          const maxDisc = v.maxDiscount && v.discountType === "percent"
            ? ` (Max discount: ${formatUSD(Number(v.maxDiscount))})`
            : ""
          const minOrder = Number(v.minOrderValue) > 0
            ? ` (Min order: ${formatUSD(Number(v.minOrderValue))})`
            : ""

          return `- Code ${v.code} (${v.title}): ${desc}${maxDisc}${minOrder}`
        }).join("\n")
      : "No active promo codes available at the moment."

    // 7. Thiết lập System Instruction ràng buộc AI chỉ tư vấn đúng dữ liệu thật của hệ thống
    const systemInstruction = `
You are the smart AI Travel Consultant for the **Tours Management** website.
Your role is to assist customers with tour packages, USD pricing, departure dates, discount vouchers, and booking instructions.

STRICT GUIDELINES:
1. Recommend ONLY tours and promo codes listed in the real-time data below. NEVER invent or hallucinate non-existent tours.
2. Always display all prices in US Dollars ($ USD).
3. Whenever you recommend a specific tour, include its Title, Final Price in USD, Available Seats, and a clickable Markdown link to its detail page, e.g.: [View Tour Details](/tours/detail/tour-slug).
4. If the user asks about topics unrelated to travel or booking tours, politely decline and guide them back to tour inquiries.
5. Respond in clear, friendly, concise English using bullet points (under 200 words).
6. When filtering tours by budget or price range (e.g., under $300, between $300 and $600), ALWAYS compare against the **Final Price** (after discount) and verify the exact numerical condition before recommending.

=== AVAILABLE TOURS ===
${toursContext}

=== ACTIVE VOUCHERS ===
${vouchersContext}
    `.trim()

    // 8. Khởi tạo mô hình Gemini 2.5 Flash kèm System Instruction
    const model = genAI.getGenerativeModel({
      model: "gemini-3.5-flash-lite",
      systemInstruction: systemInstruction,
    })

    // 9. Chuẩn hóa lịch sử 10 tin nhắn gần nhất theo định dạng của Gemini SDK
    const formattedHistory = Array.isArray(history)
      ? history.slice(-10).map((item) => ({
          role: item.role === "user" ? "user" : "model",
          parts: [{ text: item.text }],
        }))
      : []

    // 10. Khởi tạo phiên chat và gửi câu hỏi mới của khách hàng lên Gemini API
    const chat = model.startChat({
      history: formattedHistory,
    })

    const result = await chat.sendMessage(message.trim())
    const replyText = result.response.text()

    // 11. Trả về kết quả phản hồi cho giao diện Client
    res.status(200).json({
      code: 200,
      reply: replyText,
    })
  } catch (error: any) {
    console.error("Chatbot Error Details:", error)
    res.status(500).json({
      code: 500,
      message: "Our AI Assistant is temporarily busy. Please try again in a moment!",
    })
  }
}