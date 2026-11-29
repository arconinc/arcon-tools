import * as XLSX from 'xlsx'
import type { Row } from './richardson'

const MAX_BYTES = 4 * 1024 * 1024

/** First sheet of an uploaded spreadsheet as rows of strings. */
export async function readUpload(req: Request): Promise<Row[]> {
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) throw new Error('Choose a spreadsheet to upload')
  if (file.size > MAX_BYTES) throw new Error('That file is over 4 MB')
  const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: 'buffer' })
  return XLSX.utils.sheet_to_json<Row>(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '', raw: false })
}
