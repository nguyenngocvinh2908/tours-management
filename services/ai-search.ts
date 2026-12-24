import { GoogleGenerativeAI } from "@google/generative-ai"

export interface ParsedSearchQuery {
  keyword: string
  maxPrice?: number
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "")
const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" })

// Cache đơn giản trong RAM để không gọi AI lặp lại cho cùng 1 câu
const queryCache = new Map<string, ParsedSearchQuery>()

export async function parseSearchQueryWithAI(
  rawKeyword: string
): Promise<ParsedSearchQuery | null> {
  const normalized = rawKeyword.trim().toLowerCase()
  if (!normalized || !process.env.GEMINI_API_KEY) return null

  if (queryCache.has(normalized)) {
    return queryCache.get(normalized)!
  }

  const prompt = `Bạn là bộ phân tích từ khóa tìm kiếm tour du lịch.
Từ câu tìm kiếm của người dùng, hãy trả về DUY NHẤT một chuỗi JSON hợp lệ (không markdown, không giải thích) theo format:
{"keyword": string, "maxPrice": number | null}

Quy tắc:
- "keyword": từ khóa cốt lõi ngắn gọn để tìm tên địa điểm/tour (giữ tiếng Việt không dấu hoặc tiếng Anh sát tên tour, ví dụ: "ha long", "sapa", "da nang", "phu quoc"). Bỏ các từ thừa như "tour", "du lịch", "giá rẻ", "dưới 300". Nếu người dùng không nói địa điểm cụ thể thì để "".
- "maxPrice": số nguyên dương nếu có nhắc mức giá tối đa (ví dụ "dưới 300", "under 250", "< 400" -> 300, 250, 400). Nếu không có thì để null.

Câu tìm kiếm: "${rawKeyword}"`

  try {
    // Timeout 2.5s để không làm chậm trang web nếu API phản hồi lâu
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("AI timeout")), 2500)
    )

    const result = await Promise.race([
      model.generateContent(prompt),
      timeoutPromise,
    ])

    const text = result.response
      .text()
      .replace(/```json|```/g, "")
      .trim()

    const data = JSON.parse(text)
    const parsed: ParsedSearchQuery = {
      keyword: typeof data.keyword === "string" ? data.keyword.trim() : "",
      maxPrice:
        typeof data.maxPrice === "number" && !Number.isNaN(data.maxPrice)
          ? data.maxPrice
          : undefined,
    }

    queryCache.set(normalized, parsed)
    return parsed
  } catch {
    return null
  }
}