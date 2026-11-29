import * as Sentry from '@sentry/nextjs'
import type { UploadApiResponse } from 'cloudinary'
import { cloudinary } from '@/lib/cloudinary'
import { createAdminClient } from '@/lib/supabase/admin'
import { isRenderable, isUuid, parseSelection } from '@/lib/hat-mockup/request'
import { renderMockup, type DecorationSelection, type MockupSelection } from '@/lib/hat-mockup/service'

type Db = ReturnType<typeof createAdminClient>

function upload(buf: Buffer, folder: string): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ resource_type: 'image', folder }, (error, result) => (error || !result ? reject(error ?? new Error('Upload failed')) : resolve(result)))
      .end(buf)
  })
}

function decorationList(sel: MockupSelection): DecorationSelection[] {
  const list = sel.decorations?.filter((d) => d.artworkId && d.method) ?? []
  if (list.length) return list
  if (sel.artworkId && sel.method) {
    return [{ artworkId: sel.artworkId, method: sel.method, location: 'front', heightIn: sel.heightIn, offsetYIn: sel.offsetYIn }]
  }
  return []
}

export async function saveConceptVersion(args: {
  body: Record<string, unknown>
  userId: string
}) {
  const db = createAdminClient()
  const sel = parseSelection(args.body.selection)
  const customerId = isUuid(args.body.customer_id) ? args.body.customer_id : sel.customerId
  if (!customerId) throw new Error('Pick a customer before saving')
  if (!isRenderable(sel) || !sel.styleId) throw new Error('Pick a Richardson style, color, artwork and decoration method before saving')

  const decorations = decorationList(sel)
  if (!decorations.length) throw new Error('Add at least one decoration')

  const [{ data: customer }, { data: style }, { data: color }, { data: methods }] = await Promise.all([
    db.from('crm_customers').select('id, name').eq('id', customerId).is('deleted_at', null).maybeSingle(),
    db.from('hat_styles').select('*').eq('id', sel.styleId).eq('brand', 'Richardson').eq('is_active', true).maybeSingle(),
    db.from('hat_colors').select('*').eq('id', sel.colorId).eq('style_id', sel.styleId).eq('is_active', true).maybeSingle(),
    db.from('hat_decoration_methods').select('method, minimum_quantity').eq('style_id', sel.styleId),
  ])
  if (!customer) throw new Error('Customer not found')
  if (!style || !color) throw new Error('That Richardson style or color is no longer available in the catalog')

  const allowed = new Set((methods ?? []).map((m) => m.method))
  const artworkIds = [...new Set(decorations.map((d) => d.artworkId).filter((id): id is string => !!id))]
  const { data: artwork } = await db.from('crm_artwork').select('id, customer_id, name').in('id', artworkIds)
  const artById = new Map((artwork ?? []).map((a) => [a.id, a]))
  for (const decoration of decorations) {
    const art = decoration.artworkId ? artById.get(decoration.artworkId) : null
    if (!art || art.customer_id !== customerId) throw new Error('Every decoration must use artwork from the selected customer')
    if (!decoration.method || !allowed.has(decoration.method)) throw new Error('A decoration method is not available for this Richardson style')
  }

  const front = decorations.find((d) => d.location === 'front')
  if (!front) throw new Error('Add a front decoration before saving; side and back views are production notes in this phase')
  const rendered = await renderMockup(
    db,
    {
      colorId: sel.colorId,
      artworkId: front.artworkId!,
      method: front.method!,
      heightIn: front.heightIn ?? sel.heightIn,
      offsetYIn: front.offsetYIn ?? sel.offsetYIn,
    },
    1200,
    customerId,
  )
  const uploaded = await upload(rendered.image, `hat-concepts/${customerId}`)

  let conceptId = isUuid(args.body.concept_id) ? args.body.concept_id : null
  const isNewConcept = !conceptId
  let currentVersion = 0
  if (conceptId) {
    const { data: existing } = await db.from('hat_concepts').select('id, customer_id, current_version').eq('id', conceptId).maybeSingle()
    if (!existing || existing.customer_id !== customerId) throw new Error('Concept not found for this customer')
    currentVersion = existing.current_version
  } else {
    const title = typeof args.body.title === 'string' && args.body.title.trim()
      ? args.body.title.trim().slice(0, 180)
      : `${style.style_number} ${color.name} concept`
    const { data: created, error } = await db
      .from('hat_concepts')
      .insert({ customer_id: customerId, title, created_by: args.userId, updated_by: args.userId })
      .select('id, current_version')
      .single()
    if (error || !created) throw new Error(error?.message ?? 'Could not create concept')
    conceptId = created.id
    currentVersion = created.current_version
  }

  const versionNumber = currentVersion + 1
  const snapshot = {
    captured_at: new Date().toISOString(),
    supplier: 'Richardson',
    source_vendor: style.vendor,
    style: {
      id: style.id,
      source_product_id: style.source_product_id ?? style.style_number,
      style_number: style.style_number,
      name: style.name,
      url: style.url,
      description: style.details,
      profile: style.profile,
      silhouette: style.silhouette,
      last_crawled_at: style.last_crawled_at,
      inventory_status: style.inventory_status ?? 'unverified',
    },
    color: {
      id: color.id,
      source_color_id: color.source_color_id ?? color.color_code,
      name: color.name,
      hex: color.hex,
      hex_secondary: color.hex_secondary,
      image_views: color.image_views ?? {},
      inventory_status: color.inventory_status ?? 'unverified',
    },
  }
  const requirements = {
    occasion: sel.occasion ?? null,
    quantity: sel.quantity ?? null,
    budget_target_dollars: sel.budgetTarget ?? null,
    pricing_status: 'not_confirmed',
  }
  const renderedViews = [{
    location: front.location,
    image_url: uploaded.secure_url,
    cloudinary_public_id: uploaded.public_id,
    type: 'concept',
    production_proof: false,
  }]

  let version: { id: string; version: number } | null = null
  let status = 'draft'
  try {
    const { data: inserted, error: versionError } = await db
      .from('hat_concept_versions')
      .insert({
        concept_id: conceptId,
        version: versionNumber,
        session_id: isUuid(args.body.session_id) ? args.body.session_id : null,
        requirements,
        catalog_snapshot: snapshot,
        rendered_views: renderedViews,
        notes: typeof args.body.notes === 'string' ? args.body.notes.trim().slice(0, 2000) || null : null,
        created_by: args.userId,
      })
      .select('id, version')
      .single()
    if (versionError || !inserted) throw new Error(versionError?.message ?? 'Could not save concept version')
    version = inserted

    const { error: decorationError } = await db.from('hat_concept_decorations').insert(
      decorations.map((d, index) => ({
        version_id: inserted.id,
        artwork_id: d.artworkId,
        location: d.location,
        method: d.method,
        placement: { height_in: d.heightIn ?? null, offset_y_in: d.offsetYIn ?? null },
        production_notes: d.notes ?? null,
        sort_order: index,
      })),
    )
    if (decorationError) throw new Error(decorationError.message)

    status = args.body.status === 'ready_to_share' ? 'ready_to_share' : currentVersion > 0 ? 'revised' : 'draft'
    const { error: updateError } = await db
      .from('hat_concepts')
      .update({ current_version: versionNumber, status, updated_by: args.userId, updated_at: new Date().toISOString() })
      .eq('id', conceptId)
    if (updateError) throw new Error(updateError.message)
  } catch (err) {
    // No transaction across these calls, so undo by hand. A leftover version row
    // would collide on (concept_id, version) and block every later save.
    if (isNewConcept) await db.from('hat_concepts').delete().eq('id', conceptId)
    else if (version) await db.from('hat_concept_versions').delete().eq('id', version.id)
    throw err
  }

  if (isUuid(args.body.session_id)) {
    await db.from('hat_mockup_sessions').update({ saved: true }).eq('id', args.body.session_id).eq('user_id', args.userId)
  }

  return {
    id: conceptId,
    version_id: version.id,
    version: version.version,
    title: `${style.style_number} ${color.name} · v${version.version}`,
    image_url: uploaded.secure_url,
    status,
  }
}

export async function loadConcept(conceptId: string, customerId?: string | null) {
  const db = createAdminClient()
  let query = db.from('hat_concepts').select('*').eq('id', conceptId)
  if (customerId) query = query.eq('customer_id', customerId)
  const { data: concept } = await query.maybeSingle()
  if (!concept) return null
  const { data: version } = await db
    .from('hat_concept_versions')
    .select('*')
    .eq('concept_id', concept.id)
    .eq('version', concept.current_version)
    .maybeSingle()
  if (!version) return null
  const { data: decorations } = await db
    .from('hat_concept_decorations')
    .select('id, artwork_id, location, method, placement, production_notes, sort_order, crm_artwork(name)')
    .eq('version_id', version.id)
    .order('sort_order')
  return { ...concept, version, decorations: decorations ?? [] }
}

export async function duplicateConcept(conceptId: string, userId: string) {
  const source = await loadConcept(conceptId)
  if (!source) throw new Error('Concept not found')
  const db = createAdminClient()
  const { data: copy, error } = await db
    .from('hat_concepts')
    .insert({
      customer_id: source.customer_id,
      title: `${source.title} copy`,
      status: 'draft',
      current_version: 1,
      created_by: userId,
      updated_by: userId,
    })
    .select('id')
    .single()
  if (error || !copy) throw new Error(error?.message ?? 'Could not duplicate concept')
  try {
    const { data: version, error: vError } = await db.from('hat_concept_versions').insert({
      concept_id: copy.id,
      version: 1,
      requirements: source.version.requirements,
      catalog_snapshot: source.version.catalog_snapshot,
      rendered_views: source.version.rendered_views,
      notes: source.version.notes,
      created_by: userId,
    }).select('id').single()
    if (vError || !version) throw new Error(vError?.message ?? 'Could not duplicate concept version')
    if (source.decorations.length) {
      const { error: dError } = await db.from('hat_concept_decorations').insert(source.decorations.map((d: Record<string, unknown>) => ({
        version_id: version.id,
        artwork_id: d.artwork_id,
        location: d.location,
        method: d.method,
        placement: d.placement,
        production_notes: d.production_notes,
        sort_order: d.sort_order,
      })))
      if (dError) throw new Error(dError.message)
    }
  } catch (err) {
    await db.from('hat_concepts').delete().eq('id', copy.id)
    throw err
  }
  return { id: copy.id }
}

export function conceptError(err: unknown): string {
  Sentry.captureException(err)
  return err instanceof Error ? err.message : 'Could not save the concept'
}
