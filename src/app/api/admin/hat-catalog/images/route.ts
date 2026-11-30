import { createHash } from 'crypto'
import * as Sentry from '@sentry/nextjs'
import sharp from 'sharp'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, ok } from '@/lib/api/respond'
import { requireAdmin } from '@/lib/hat-mockup/admin-guard'
import { isUuid } from '@/lib/hat-mockup/request'
import { BLANKS_BUCKET } from '@/lib/hat-catalog/config'
import { matchImageColor, parseImageName } from '@/lib/hat-catalog/richardson'

export const runtime = 'nodejs'
export const maxDuration = 30

const MAX_BYTES = 4 * 1024 * 1024

type Color = { id: string; style_id: string; name: string; front_image_path: string | null }
const COLOR_FIELDS = 'id, style_id, name, front_image_path'

// POST /api/admin/hat-catalog/images  (multipart "file": one Richardson FINAL image, optional "color_id")
// Without color_id the filename picks the color. When it can't, the reply lists the style's colors.
export async function POST(req: Request) {
  const guard = await requireAdmin()
  if (guard.res) return guard.res
  try {
    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) return badRequest('Choose an image to upload')
    if (file.size > MAX_BYTES) return badRequest('That image is over 4 MB')
    const colorId = form?.get('color_id')
    const db = createAdminClient()

    let color: Color | null = null
    if (isUuid(colorId)) {
      const { data, error } = await db.from('hat_colors').select(COLOR_FIELDS).eq('id', colorId).maybeSingle<Color>()
      if (error) throw new Error(error.message)
      if (!data)return badRequest('Hat color not found')
      color = data
    } else {
      const parsed = parseImageName(file.name)
      if (!parsed) return badRequest('Expected a Richardson filename like 112_Black-White_FINAL.jpg')
      const { data: style, error: styleError } = await db.from('hat_styles').select('id').eq('vendor', 'richardson').eq('style_number', parsed.styleNumber).maybeSingle()
      if (styleError) throw new Error(styleError.message)
      if (!style) return badRequest(`Style ${parsed.styleNumber} is not in the catalog`)
      const { data: colors, error: colorsError } = await db.from('hat_colors').select(COLOR_FIELDS).eq('style_id', style.id).eq('is_active', true).order('name')
      if (colorsError) throw new Error(colorsError.message)
      const list = (colors ?? []) as Color[]
      color = matchImageColor(parsed.color, list)
      if (!color) return ok({ matched: false, colors: list.map(({ id, name }) => ({ id, name })) })
    }

    // Decoding also rejects anything that isn't really an image.
    const image = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer()
    // The content hash keeps a replaced image from being served stale by the CDN.
    const path = `${color.style_id}/${color.id}-${createHash('sha1').update(image).digest('hex').slice(0, 8)}.jpg`
    const bucket = db.storage.from(BLANKS_BUCKET)
    const { error: uploadError } = await bucket.upload(path, image, { contentType: 'image/jpeg', upsert: true })
    if (uploadError) throw new Error(uploadError.message)
    const { error } = await db.from('hat_colors').update({ front_image_path: path }).eq('id', color.id)
    if (error) throw new Error(error.message)
    if (color.front_image_path && color.front_image_path !== path) await bucket.remove([color.front_image_path])

    return ok({ matched: true, color: color.name })
  } catch (err) {
    Sentry.captureException(err)
    return badRequest(err instanceof Error ? err.message : 'Could not save that image')
  }
}
