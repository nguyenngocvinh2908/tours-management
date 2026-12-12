import { Response } from 'express'
import * as XLSX from 'xlsx'
import { parseStringPromise } from 'xml2js'

const escapeXml = (value: any): string => {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Xuất mảng dữ liệu ra file Excel (.xlsx), JSON (.json) hoặc XML (.xml)
 */
export const sendExportResponse = (
  res: Response,
  rows: Record<string, any>[],
  options: {
    format: string
    filePrefix: string
    sheetName?: string
    xmlRootTag?: string
    xmlItemTag?: string
  }
) => {
  const format = (options.format || 'xlsx').toLowerCase()
  const dateTag = new Date().toISOString().slice(0, 10)
  const fileName = `${options.filePrefix}-${dateTag}`

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}.json"`)
    return res.send(JSON.stringify(rows, null, 2))
  }

  if (format === 'xml') {
    const rootTag = options.xmlRootTag || 'items'
    const itemTag = options.xmlItemTag || 'item'
    const itemsXml = rows
      .map((row) => {
        const fields = Object.entries(row)
          .map(([k, v]) => `    <${k}>${escapeXml(v)}</${k}>`)
          .join('\n')
        return `  <${itemTag}>\n${fields}\n  </${itemTag}>`
      })
      .join('\n')

    const xmlString = `<?xml version="1.0" encoding="UTF-8"?>\n<${rootTag}>\n${itemsXml}\n</${rootTag}>`
    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}.xml"`)
    return res.send(xmlString)
  }

  // Mặc định xuất file Excel (.xlsx)
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, options.sheetName || 'Data')
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}.xlsx"`)
  return res.send(buffer)
}

/**
 * Đọc dữ liệu từ buffer file upload (.xlsx, .xls, .json, .xml) thành mảng object
 */
export const parseImportFile = async (
  file: Express.Multer.File,
  xmlRootKey = 'tours',
  xmlItemKey = 'tour'
): Promise<Record<string, any>[]> => {
  const fileName = file.originalname.toLowerCase()

  if (fileName.endsWith('.json')) {
    const parsed = JSON.parse(file.buffer.toString('utf-8'))
    return Array.isArray(parsed) ? parsed : parsed[xmlRootKey] || []
  }

  if (fileName.endsWith('.xml')) {
    const parsedXml = await parseStringPromise(file.buffer.toString('utf-8'), {
      explicitArray: false
    })
    const rawItems = parsedXml?.[xmlRootKey]?.[xmlItemKey] || []
    return Array.isArray(rawItems) ? rawItems : [rawItems]
  }

  if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
    const workbook = XLSX.read(file.buffer, { type: 'buffer' })
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
    return XLSX.utils.sheet_to_json(firstSheet)
  }

  throw new Error('UNSUPPORTED_FORMAT')
}