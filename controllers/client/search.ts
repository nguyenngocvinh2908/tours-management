import { Request, Response } from "express"
import sequelize from "../../config/database"
import QueryTypes from "sequelize/lib/query-types"
import { getFirstImage } from "../../helpers/handleImageTour"
import { searchToursMeili } from "../../services/search"
import { parseSearchQueryWithAI } from "../../services/ai-search"

const LIMIT_ITEM = 6

function extractBudgetFilter(keyword: string): { cleanQuery: string; maxPrice?: number } {
  const match = keyword.match(/(?:under|below|dưới|duoi)\s*\$?\s*(\d+)/i)
  if (!match) return { cleanQuery: keyword }

  const maxPrice = Number(match[1])
  const cleanQuery = keyword.replace(match[0], "").trim()
  return {
    cleanQuery,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
  }
}

// [ GET ] /search/:type
export const index = async (req: Request, res: Response) => {
  const { type } = req.params
  const rawKeyword = req.query.keyword
  const keyword = typeof rawKeyword === "string" ? rawKeyword.trim() : ""

  if (type === "result") {
    if (!keyword) {
      return res.redirect("/tours")
    }

    const page = parseInt(req.query.page as string) || 1
    const skip = (page - 1) * LIMIT_ITEM
    const { cleanQuery, maxPrice } = extractBudgetFilter(keyword)

    let meiliResult = await searchToursMeili({
      keyword: cleanQuery || keyword,
      page,
      limit: LIMIT_ITEM,
      maxPrice,
    })

    let aiApplied: { keyword: string; maxPrice?: number } | null = null

    const looksNatural =
      keyword.split(/\s+/).filter(Boolean).length >= 4 ||
      /(dưới|duoi|under|below|giá|gia|<|\$)/i.test(keyword)

    if (looksNatural || (meiliResult !== null && meiliResult.totalHits === 0)) {
      const parsed = await parseSearchQueryWithAI(keyword)
      if (parsed) {
        const effectiveMaxPrice = parsed.maxPrice ?? maxPrice
        const effectiveKeyword = parsed.keyword || cleanQuery || keyword

        const retryResult = await searchToursMeili({
          keyword: effectiveKeyword,
          page,
          limit: LIMIT_ITEM,
          maxPrice: effectiveMaxPrice,
        })

        if (retryResult && retryResult.totalHits > 0) {
          meiliResult = retryResult
          aiApplied = {
            keyword: effectiveKeyword,
            maxPrice: effectiveMaxPrice,
          }
        }
      }
    }

    if (meiliResult) {
      return res.render("client/pages/tours/index", {
        titlePage: `Search results for "${keyword}"`,
        currentPath: "/tours",
        keyword,
        tours: meiliResult.hits,
        aiApplied,
        pagination: {
          currentPage: page,
          totalPages: meiliResult.totalPages,
          baseUrl: `/search/result?keyword=${encodeURIComponent(keyword)}`,
          market: true,
        },
      })
    }

    // Fallback MySQL nếu Meilisearch chưa chạy
    const fallbackKeyword = aiApplied?.keyword || cleanQuery || keyword
    const whereParts = [
      "title LIKE :keyword",
      "deleted = false",
      "status = 'active'",
    ]
    const replacements: Record<string, any> = {
      keyword: `%${fallbackKeyword}%`,
      limit: LIMIT_ITEM,
      offset: skip,
    }

    if (typeof aiApplied?.maxPrice === "number") {
      whereParts.push("ROUND(price * (1 - discount/100), 0) <= :maxPrice")
      replacements.maxPrice = aiApplied.maxPrice
    }

    const whereSql = whereParts.join(" AND ")

    const countRecordsKeyword: any = await sequelize.query(
      `
        SELECT COUNT(*) as total
        FROM tours
        WHERE ${whereSql}
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      }
    )

    const totalRecords = (countRecordsKeyword[0]?.total as number) || 0
    const totalPages = Math.ceil(totalRecords / LIMIT_ITEM)

    const searchTours: any = await sequelize.query(
      `
        SELECT tours.*,
        ROUND(tours.price * (1 - tours.discount/100), 0) AS price_special
        FROM tours
        WHERE ${whereSql.replace(/\b(title|deleted|status|price|discount)\b/g, "tours.$1")}
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      }
    )

    searchTours.forEach((item: any) => {
      item.image = getFirstImage(item.images)
      item.price_special = parseInt(item.price_special)
    })

    return res.render("client/pages/tours/index", {
      titlePage: `Search results for "${keyword}"`,
      currentPath: "/tours",
      keyword,
      tours: searchTours,
      aiApplied,
      pagination: {
        currentPage: page,
        totalPages,
        baseUrl: `/search/result?keyword=${encodeURIComponent(keyword)}`,
        market: true,
      },
    })
  }

  if (type === "suggest") {
    if (!keyword) {
      return res.json({
        code: 200,
        tourRecords: [],
      })
    }

    const { cleanQuery, maxPrice } = extractBudgetFilter(keyword)
    const meiliSuggest = await searchToursMeili({
      keyword: cleanQuery || keyword,
      page: 1,
      limit: 6,
      maxPrice,
    })

    if (meiliSuggest) {
      return res.json({
        code: 200,
        message: "Successful",
        tourRecords: meiliSuggest.hits,
      })
    }

    // Fallback MySQL
    const toursSuggest: any = await sequelize.query(
      `
        SELECT
          id, title, slug, images, price, discount,
          ROUND(price * (1 - discount/100), 0) AS price_special
        FROM tours
        WHERE
          title LIKE :keyword
          AND deleted = false
          AND status = 'active'
      `,
      {
        replacements: { keyword: `%${keyword}%` },
        type: QueryTypes.SELECT,
      }
    )

    toursSuggest.forEach((item: any) => {
      item.image = getFirstImage(item.images)
      item.price_special = parseInt(item.price_special)
    })

    return res.json({
      code: 200,
      message: "Successful",
      tourRecords: toursSuggest,
    })
  }
}