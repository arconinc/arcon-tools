import * as Sentry from '@sentry/nextjs'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, ok } from '@/lib/api/respond'
import { requireAdmin } from '@/lib/hat-mockup/admin-guard'
import { METHODS } from '@/lib/hat-mockup/request'
import { DECORATED_MINIMUM, missingTooMuch, parseStyleRows } from '@/lib/hat-catalog/richardson'
import { readUpload } from '@/lib/hat-catalog/upload'

export const runtime = 'nodejs'

// POST /api/admin/hat-catalog/styles  (multipart "file": columns Style, Name)
export async function POST(req: Request) {
  const guard = await requireAdmin()
  if (guard.res) return guard.res
  try {
    const styles = parseStyleRows(await readUpload(req))
    if (!styles.length) return badRequest('No cap styles found in that file')

    const db = createAdminClient()
    const { data: existing, error: readError } = await db.from('hat_styles').select('id, style_number, is_active').eq('vendor', 'richardson')
    if (readError) throw new Error(readError.message)
    const incoming = new Set(styles.map((s) => s.styleNumber))
    const active = (existing ?? []).filter((s) => s.is_active)
    if (missingTooMuch(active.length, active.filter((s) => incoming.has(s.style_number)).length)) {
      return badRequest('That file is missing more than half of the current styles, so nothing was changed')
    }

    const { data: saved, error } = await db
      .from('hat_styles')
      .upsert(
        styles.map((s) => ({
          vendor: 'richardson',
          brand: 'Richardson',
          style_number: s.styleNumber,
          name: s.name,
          profile: s.profile,
          is_active: true,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: 'vendor,style_number' },
      )
      .select('id')
    if (error || !saved) throw new Error(error?.message ?? 'Could not save styles')

    const { error: methodError } = await db.from('hat_decoration_methods').upsert(
      saved.flatMap((style) => METHODS.map((method) => ({ style_id: style.id, method, minimum_quantity: DECORATED_MINIMUM }))),
      { onConflict: 'style_id,method' },
    )
    if (methodError) throw new Error(methodError.message)

    const gone = active.filter((s) => !incoming.has(s.style_number)).map((s) => s.id)
    if (gone.length) {
      const { error: goneError } = await db.from('hat_styles').update({ is_active: false }).in('id', gone)
      if (goneError) throw new Error(goneError.message)
    }

    const known = new Set((existing ?? []).map((s) => s.style_number))
    return ok({ styles: styles.length, added: styles.filter((s) => !known.has(s.styleNumber)).length, deactivated: gone.length })
  } catch (err) {
    Sentry.captureException(err)
    return badRequest(err instanceof Error ? err.message : 'Could not read that file')
  }
}
