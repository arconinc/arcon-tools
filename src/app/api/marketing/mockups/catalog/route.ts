import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { summarizeStock } from '@/lib/hat-catalog/richardson'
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
      .select('id, name, hex, hex_secondary, front_image_path, inventory_status, stock, phaseout, inventory_checked_at')
      .eq('style_id', styleId)
      .eq('is_active', true)
      .order('name')
    return ok({
      colors: (data ?? []).map(({ stock, ...color }) => ({
        ...color,
        stock: color.inventory_checked_at ? summarizeStock(stock) : null,
        front_image_url: color.front_image_path ? publicBlankUrl(db, color.front_image_path) : null,
      })),
    })
  }

  const { data: styles } = await db
    .from('hat_styles')
    .select('id, brand, style_number, name, silhouette, profile, details, inventory_status, hat_decoration_methods(method, minimum_quantity)')
    .eq('brand', 'Richardson')
    .eq('is_active', true)
    .order('brand')
    .order('style_number')
  return ok({ styles: styles ?? [] })
}
