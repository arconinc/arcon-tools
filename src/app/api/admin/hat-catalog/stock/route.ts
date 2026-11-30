import * as Sentry from '@sentry/nextjs'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, ok } from '@/lib/api/respond'
import { requireAdmin } from '@/lib/hat-mockup/admin-guard'
import { missingTooMuch, parseStockRows, stockStatus, summarizeStock, swatchHex } from '@/lib/hat-catalog/richardson'
import { readUpload } from '@/lib/hat-catalog/upload'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST /api/admin/hat-catalog/stock  (multipart "file": Richardson's stock inventory spreadsheet)
export async function POST(req: Request) {
  const guard = await requireAdmin()
  if (guard.res) return guard.res
  try {
    const colors = parseStockRows(await readUpload(req))
    const db = createAdminClient()
    const { data: styles, error: readError } = await db.from('hat_styles').select('id, style_number').eq('vendor', 'richardson').eq('is_active', true)
    if (readError) throw new Error(readError.message)
    if (!styles?.length) return badRequest('Upload the style list first')

    const styleId = new Map(styles.map((s) => [s.style_number, s.id]))
    const matched = colors.filter((c) => styleId.has(c.styleNumber))
    const matchedStyles = new Set(matched.map((c) => c.styleNumber))
    if (missingTooMuch(styles.length, matchedStyles.size)) {
      return badRequest('That file covers less than half of the catalog styles, so nothing was changed')
    }

    const checkedAt = new Date().toISOString()
    const totals = new Map<string, number>()
    const rows = matched.map((color) => {
      const id = styleId.get(color.styleNumber)!
      const { total } = summarizeStock(color.stock)
      totals.set(id, (totals.get(id) ?? 0) + total)
      const swatch = swatchHex(color.name)
      return {
        style_id: id,
        color_code: color.code,
        source_color_id: color.code,
        name: color.name,
        hex: swatch.hex,
        hex_secondary: swatch.hexSecondary,
        stock: color.stock,
        phaseout: color.phaseout,
        inventory_status: stockStatus(total),
        inventory_checked_at: checkedAt,
        // Phased-out colors are offered only while stock remains.
        is_active: !(color.phaseout && total === 0),
      }
    })
    const { error } = await db.from('hat_colors').upsert(rows, { onConflict: 'style_id,color_code' })
    if (error) throw new Error(error.message)

    // Colors the file no longer lists, including every color of a style that dropped out entirely.
    const { error: staleError } = await db
      .from('hat_colors')
      .update({ is_active: false })
      .in('style_id', styles.map((s) => s.id))
      .or(`inventory_checked_at.is.null,inventory_checked_at.lt.${checkedAt}`)
    if (staleError) throw new Error(staleError.message)

    for (const status of ['available', 'limited', 'unavailable'] as const) {
      const ids = [...totals].filter(([, total]) => stockStatus(total) === status).map(([id]) => id)
      if (!ids.length) continue
      const { error: styleError } = await db.from('hat_styles').update({ inventory_status: status, inventory_checked_at: checkedAt }).in('id', ids)
      if (styleError) throw new Error(styleError.message)
    }

    const absent = styles.filter((s) => !totals.has(s.id)).map((s) => s.id)
    if (absent.length) {
      const { error: absentError } = await db.from('hat_styles').update({ inventory_status: 'unverified', inventory_checked_at: null }).in('id', absent)
      if (absentError) throw new Error(absentError.message)
    }

    return ok({
      colors: rows.length,
      styles: matchedStyles.size,
      stylesWithoutStock: styles.filter((s) => !matchedStyles.has(s.style_number)).map((s) => s.style_number),
      // Mostly apparel and beanies, which the designer doesn't offer.
      unmatched: [...new Set(colors.filter((c) => !styleId.has(c.styleNumber)).map((c) => c.styleNumber))],
    })
  } catch (err) {
    Sentry.captureException(err)
    return badRequest(err instanceof Error ? err.message : 'Could not read that file')
  }
}
