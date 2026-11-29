import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ok } from '@/lib/api/respond'
import { requireMockupUser } from '@/lib/hat-mockup/guard'
import { isUuid } from '@/lib/hat-mockup/request'
import { publicBlankUrl } from '@/lib/hat-mockup/service'

// GET /api/marketing/mockups/catalog            → active hat styles for the pickers
// GET /api/marketing/mockups/catalog?style_id=  → that style's colors
export async function GET(req: NextRequest) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const db = createAdminClient()
  const styleId = req.nextUrl.searchParams.get('style_id')

  if (isUuid(styleId)) {
    const { data } = await db
      .from('hat_colors')
      .select('id, name, hex, hex_secondary, front_image_path, image_views, inventory_status')
      .eq('style_id', styleId)
      .eq('is_active', true)
      .order('name')
    return ok({
      colors: (data ?? []).map((color) => ({
        ...color,
        front_image_url: color.front_image_path ? publicBlankUrl(db, color.front_image_path) : null,
      })),
    })
  }

  const [{ data: styles }, { data: lastSync }] = await Promise.all([
    db
      .from('hat_styles')
      .select('id, brand, style_number, name, url, silhouette, profile, details, inventory_status, last_crawled_at, hat_decoration_methods(method, minimum_quantity)')
      .eq('brand', 'Richardson')
      .eq('is_active', true)
      .order('brand')
      .order('style_number'),
    db.from('hat_catalog_syncs').select('finished_at, status, new_count, changed_count, unchanged_count, failed_count, newly_missing_count').eq('status', 'ok').order('finished_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  return ok({ styles: styles ?? [], syncedAt: lastSync?.finished_at ?? null, sync: lastSync ?? null })
}
