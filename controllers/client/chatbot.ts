import dotenv from "dotenv"
dotenv.config()

import { Request, Response } from "express"
import { GoogleGenerativeAI } from "@google/generative-ai"
import Tour from "../../models/tour"
import Voucher from "../../models/voucher"
import { Op } from "sequelize"

interface ChatMessage {
  role: "user" | "model"
  text: string
}

type SupportedLang = "vi" | "en"

function normalizeLang(raw?: unknown): SupportedLang {
  if (typeof raw === "string" && raw.toLowerCase().startsWith("vi")) {
    return "vi"
  }
  return "en"
}

function detectLanguage(text: string, fallback: SupportedLang): SupportedLang {
  const hasVietnameseChars =
    /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
      text
    )
  if (hasVietnameseChars) return "vi"

  const lower = text.toLowerCase()
  const viKeywords = [
    "xin chao",
    "tour",
    "gia",
    "ma giam gia",
    "voucher",
    "dat tour",
    "khoi hanh",
    "duoi",
    "noi bat",
    "tu van",
  ]
  const enKeywords = [
    "hello",
    "hi",
    "price",
    "voucher",
    "promo",
    "book",
    "departure",
    "under",
    "featured",
    "recommend",
  ]

  const viScore = viKeywords.filter((k) => lower.includes(k)).length
  const enScore = enKeywords.filter((k) => lower.includes(k)).length

  if (viScore > enScore) return "vi"
  if (enScore > viScore) return "en"
  return fallback
}

// [POST] /api/chatbot/ask
export const askChatbot = async (req: Request, res: Response): Promise<void> => {
  const cookieLang = normalizeLang(req.cookies?.lang)
  const defaultLang = normalizeLang(req.body?.lang ?? cookieLang)

  try {
    const { message, history } = req.body as {
      message?: string
      history?: ChatMessage[]
    }

    const trimmedMessage = message?.trim() || ""
    const replyLang = detectLanguage(trimmedMessage, defaultLang)

    if (!trimmedMessage) {
      res.status(400).json({
        code: 400,
        message:
          replyLang === "vi"
            ? "Vui lòng nhập câu hỏi của bạn!"
            : "Please enter your question!",
      })
      return
    }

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

    const now = new Date()
    const activeVouchers = await Voucher.findAll({
      where: {
        status: 1,
        stock: { [Op.gt]: 0 },
        [Op.and]: [
          {
            [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: now } }],
          },
          {
            [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }],
          },
        ],
      },
      limit: 10,
      raw: true,
    })

    const formatUSD = (val: number) =>
      `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

    const toursContext =
      activeTours.length > 0
        ? activeTours
            .map((t: any, idx: number) => {
              const basePrice = Number(t.price) || 0
              const discount = Number(t.discount) || 0
              const finalPrice = basePrice * (1 - discount / 100)
              const startDate = t.timeStart
                ? new Date(t.timeStart).toLocaleDateString(
                    replyLang === "vi" ? "vi-VN" : "en-US"
                  )
                : replyLang === "vi"
                  ? "Liên hệ"
                  : "Contact us"

              const title =
                replyLang === "vi" && t.title_vi ? t.title_vi : t.title

              return `${idx + 1}. [${t.code || "TOUR"}] ${title} | Original Price: ${formatUSD(basePrice)} | Discount: ${discount}% -> Final Price: ${formatUSD(finalPrice)} | Available Seats: ${t.stock} | Departure: ${startDate} | Detail Link: /tours/detail/${t.slug}`
            })
            .join("\n")
        : "No active tours are currently available."

    const vouchersContext =
      activeVouchers.length > 0
        ? activeVouchers
            .map((v: any) => {
              const desc =
                v.discountType === "percent"
                  ? `${v.discountValue}% OFF`
                  : `${formatUSD(Number(v.discountValue))} OFF`
              const maxDisc =
                v.maxDiscount && v.discountType === "percent"
                  ? ` (Max discount: ${formatUSD(Number(v.maxDiscount))})`
                  : ""
              const minOrder =
                Number(v.minOrderValue) > 0
                  ? ` (Min order: ${formatUSD(Number(v.minOrderValue))})`
                  : ""

              return `- Code ${v.code} (${v.title}): ${desc}${maxDisc}${minOrder}`
            })
            .join("\n")
        : "No active promo codes available at the moment."

    const languageRule =
      replyLang === "vi"
        ? "Respond in clear, friendly, concise Vietnamese using bullet points (under 200 words)."
        : "Respond in clear, friendly, concise English using bullet points (under 200 words)."

    const systemInstruction = `
You are the smart AI Travel Consultant for the **Tours Management** website.
Your role is to assist customers with tour packages, USD pricing, departure dates, discount vouchers, and booking instructions.

STRICT GUIDELINES:
1. Recommend ONLY tours and promo codes listed in the real-time data below. NEVER invent or hallucinate non-existent tours.
2. Always display all prices in US Dollars ($ USD).
3. Whenever you recommend a specific tour, include its Title, Final Price in USD, Available Seats, and a clickable Markdown link to its detail page, e.g.: [View Tour Details](/tours/detail/tour-slug).
4. If the user asks about topics unrelated to travel or booking tours, politely decline and guide them back to tour inquiries.
5. ${languageRule} Follow the user's latest message language first; if ambiguous, default to ${replyLang === "vi" ? "Vietnamese" : "English"}.
6. When filtering tours by budget or price range (e.g., under $300, between $300 and $600), ALWAYS compare against the **Final Price** (after discount) and verify the exact numerical condition before recommending.

=== AVAILABLE TOURS ===
${toursContext}

=== ACTIVE VOUCHERS ===
${vouchersContext}
    `.trim()

    const model = genAI.getGenerativeModel({
      model: "gemini-3.5-flash-lite",
      systemInstruction,
    })

    const formattedHistory = Array.isArray(history)
      ? history.slice(-10).map((item) => ({
          role: item.role === "user" ? "user" : "model",
          parts: [{ text: item.text }],
        }))
      : []

    const chat = model.startChat({
      history: formattedHistory,
    })

    const result = await chat.sendMessage(trimmedMessage)
    const replyText = result.response.text()

    res.status(200).json({
      code: 200,
      reply: replyText,
    })
  } catch (error: any) {
    console.error("Chatbot Error Details:", error)
    res.status(500).json({
      code: 500,
      message:
        defaultLang === "vi"
          ? "Trợ lý AI hiện đang bận. Vui lòng thử lại sau ít phút!"
          : "Our AI Assistant is temporarily busy. Please try again in a moment!",
    })
  }
}

// [POST] /api/chatbot/ocr
export const ocrChatbotImage = async (req: Request, res: Response): Promise<void> => {
  const lang = normalizeLang(req.cookies?.lang ?? req.body?.lang)

  try {
    if (!req.file) {
      res.status(400).json({
        code: 400,
        message: lang === "vi" ? "Vui lòng chọn ảnh!" : "Please select an image!",
      })
      return
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      res.status(500).json({
        code: 500,
        message: "Server error: GEMINI_API_KEY is missing.",
      })
      return
    }

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" })

    const prompt =
      lang === "vi"
        ? "Trích xuất toàn bộ văn bản (chữ, số) có trong ảnh này. Chỉ trả về văn bản gốc, không giải thích thêm."
        : "Extract all text (letters, numbers) visible in this image. Return only the extracted text, no extra explanation."

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: req.file.buffer.toString("base64"),
          mimeType: req.file.mimetype,
        },
      },
    ])

    const text = result.response.text().trim()

    res.status(200).json({
      code: 200,
      text,
      message: lang === "vi" ? "Đã trích xuất chữ từ ảnh!" : "Text extracted from image!",
    })
  } catch (error: any) {
    console.error("Chatbot OCR Error:", error)
    res.status(500).json({
      code: 500,
      message:
        error?.message ||
        (lang === "vi" ? "Không thể đọc ảnh lúc này." : "Failed to read image right now."),
    })
  }
}