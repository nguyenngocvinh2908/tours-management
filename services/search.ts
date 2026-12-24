import { getFirstImage } from "../helpers/handleImageTour"

const MEILI_HOST = (
  process.env.MEILISEARCH_HOST || "http://127.0.0.1:7700"
).replace(/\/+$/, "")

const MEILI_KEY = (
  process.env.MEILISEARCH_API_KEY ||
  process.env.MEILI_MASTER_KEY ||
  process.env.MEILI_API_KEY ||
  ""
).trim()

const MEILI_INDEX = (process.env.MEILISEARCH_INDEX || "tours").trim()

export interface TourSearchDoc {
  id: number
  title: string
  code: string | null
  slug: string
  image: string
  price: number
  discount: number
  price_special: number
  stock: number
  status: string
  deleted: boolean
  position: number
  timeStart: number | null
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  }
  if (MEILI_KEY) {
    headers["Authorization"] = `Bearer ${MEILI_KEY}`
  }
  return headers
}

async function assertMeiliOk(res: Response, action: string): Promise<void> {
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`Meilisearch ${action} failed: ${res.status} ${body}`)
  }
}

export function toTourSearchDoc(tour: any): TourSearchDoc {
  const price = Number(tour.price) || 0
  const discount = Number(tour.discount) || 0
  const priceSpecial = Math.round(price * (1 - discount / 100))

  return {
    id: Number(tour.id),
    title: tour.title || "",
    code: tour.code || null,
    slug: tour.slug,
    image: getFirstImage(tour.images) || "",
    price,
    discount,
    price_special: priceSpecial,
    stock: Number(tour.stock) || 0,
    status: tour.status || "active",
    deleted: Boolean(tour.deleted),
    position: Number(tour.position) || 0,
    timeStart: tour.timeStart ? new Date(tour.timeStart).getTime() : null,
  }
}

export async function ensureToursIndexSettings(): Promise<void> {
  const createRes = await fetch(`${MEILI_HOST}/indexes`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ uid: MEILI_INDEX, primaryKey: "id" }),
  })

  // 409 = index đã tồn tại, chấp nhận được
  if (!createRes.ok && createRes.status !== 409) {
    await assertMeiliOk(createRes, "create index")
  }

  const settingsRes = await fetch(`${MEILI_HOST}/indexes/${MEILI_INDEX}/settings`, {
    method: "PATCH",
    headers: getHeaders(),
    body: JSON.stringify({
      searchableAttributes: ["title", "code", "slug"],
      filterableAttributes: ["status", "deleted", "price_special", "stock"],
      sortableAttributes: ["position", "price_special", "timeStart"],
    }),
  })

  await assertMeiliOk(settingsRes, "update settings")
}

export async function syncTourToMeili(tour: any): Promise<void> {
  const doc = toTourSearchDoc(tour)
  if (doc.deleted || doc.status !== "active") {
    await removeTourFromMeili(doc.id)
    return
  }

  const res = await fetch(`${MEILI_HOST}/indexes/${MEILI_INDEX}/documents`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify([doc]),
  })

  await assertMeiliOk(res, "sync single tour")
}

export async function syncToursBatchToMeili(tours: any[]): Promise<void> {
  const docs = tours
    .map(toTourSearchDoc)
    .filter((d) => !d.deleted && d.status === "active")

  if (docs.length === 0) return

  const res = await fetch(`${MEILI_HOST}/indexes/${MEILI_INDEX}/documents`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(docs),
  })

  await assertMeiliOk(res, "sync batch")
}

export async function removeTourFromMeili(tourId: number): Promise<void> {
  const res = await fetch(`${MEILI_HOST}/indexes/${MEILI_INDEX}/documents/${tourId}`, {
    method: "DELETE",
    headers: getHeaders(),
  })

  // 404 = document chưa từng tồn tại trong index
  if (!res.ok && res.status !== 404) {
    await assertMeiliOk(res, "delete document")
  }
}

export async function searchToursMeili(params: {
  keyword: string
  page?: number
  limit?: number
  maxPrice?: number
}): Promise<{
  hits: TourSearchDoc[]
  totalHits: number
  totalPages: number
} | null> {
  const page = Math.max(1, params.page || 1)
  const limit = Math.max(1, params.limit || 6)
  const filterParts = ["deleted = false", 'status = "active"']

  if (typeof params.maxPrice === "number" && !Number.isNaN(params.maxPrice)) {
    filterParts.push(`price_special <= ${params.maxPrice}`)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)

  try {
    const res = await fetch(`${MEILI_HOST}/indexes/${MEILI_INDEX}/search`, {
      method: "POST",
      headers: getHeaders(),
      signal: controller.signal,
      body: JSON.stringify({
        q: params.keyword,
        page,
        hitsPerPage: limit,
        filter: filterParts.join(" AND "),
        sort: ["position:asc"],
      }),
    })

    if (!res.ok) return null
    const data: any = await res.json()

    return {
      hits: Array.isArray(data.hits) ? data.hits : [],
      totalHits: Number(data.totalHits) || 0,
      totalPages: Number(data.totalPages) || 0,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}