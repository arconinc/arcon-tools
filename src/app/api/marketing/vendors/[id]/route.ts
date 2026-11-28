import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/crm/require-user'
import { unauthorized, notFound, serverError, ok } from '@/lib/api/respond'
import { stripReadOnly } from '@/lib/api/sanitize'
import { setEntityTags } from '@/lib/crm/tags'
import { withAssigneeNames } from '@/lib/crm/task-enrich'

// GET /api/marketing/vendors/[id]
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id } = await params
  const adminClient = createAdminClient()

  const { data: vendor, error } = await adminClient
    .from('crm_vendors')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .single()

  if (error || !vendor) return notFound('Vendor not found')

  const [contactsRes, filesRes, tasksRes, createdByUserRes, entityTagsRes] = await Promise.all([
    adminClient.from('crm_contacts').select('id, first_name, last_name, title, email, phone, type_of_contact, rep_type, created_at').eq('vendor_id', id).is('deleted_at', null).order('last_name'),
    adminClient.from('crm_files').select('id, label, url, created_at').eq('vendor_id', id).order('created_at', { ascending: false }),
    adminClient
      .from('crm_tasks')
      .select('id, title, status, priority, due_date, category, assigned_to')
      .eq('vendor_id', id)
      .neq('status', 'completed')
      .order('due_date', { ascending: true })
      .limit(10),
    adminClient.from('users').select('id, display_name, email').eq('id', vendor.created_by).single(),
    adminClient
      .from('crm_entity_tags')
      .select('crm_tags(id, name, color)')
      .eq('entity_type', 'vendor')
      .eq('entity_id', id),
  ])

  const tags = (entityTagsRes.data ?? []).map((r: any) => r.crm_tags).filter(Boolean)

  let brand_data = null
  if (vendor.brand_data_id) {
    const { data } = await adminClient.from('crm_brand_data').select('*').eq('id', vendor.brand_data_id).single()
    brand_data = data ?? null
  }

  return ok({
    ...vendor,
    contacts: contactsRes.data ?? [],
    files: filesRes.data ?? [],
    tasks: await withAssigneeNames(adminClient, tasksRes.data ?? []),
    created_by_user: createdByUserRes.data ?? null,
    tags,
    brand_data,
  })
}

// PATCH /api/marketing/vendors/[id]
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id } = await params
  const body = await req.json()
  const { tag_ids, ...rest } = body
  const updates = stripReadOnly(rest, ['tags', 'contacts', 'files', 'tasks', 'created_by_user', 'brand_data', 'deleted_at'])

  const adminClient = createAdminClient()

  if (Array.isArray(tag_ids)) {
    await setEntityTags(adminClient, 'vendor', id, tag_ids)
    if (Object.keys(updates).length === 0) return ok({ ok: true })
  }

  const { data, error } = await adminClient
    .from('crm_vendors')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null)
    .select()
    .single()

  if (error) return serverError(error.message)
  return ok(data)
}

// DELETE /api/marketing/vendors/[id] — soft delete, open to every signed-in user (supplier cleanup)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id } = await params
  const adminClient = createAdminClient()
  const { error } = await adminClient
    .from('crm_vendors')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)

  if (error) return serverError(error.message)
  return ok({ ok: true })
}
