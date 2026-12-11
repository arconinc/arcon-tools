import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/crm/require-user'
import { parseFileNote } from '@/lib/crm/file-note'
import { unauthorized, notFound, badRequest, serverError, ok } from '@/lib/api/respond'

// PATCH /api/marketing/customers/[id]/files/[fileId] — edit the note
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id, fileId } = await params
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return badRequest('Invalid JSON body')
  const parsed = parseFileNote(body.note)
  if ('error' in parsed) return badRequest(parsed.error)

  const { data, error } = await createAdminClient()
    .from('crm_files')
    .update({ note: parsed.value })
    .eq('id', fileId)
    .eq('customer_id', id)
    .select('id, label, url, note, created_at')
    .single()

  if (error || !data) return notFound('File not found')
  return ok(data)
}

// DELETE /api/marketing/customers/[id]/files/[fileId]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id, fileId } = await params
  const adminClient = createAdminClient()

  const { data: file } = await adminClient
    .from('crm_files')
    .select('id, added_by')
    .eq('id', fileId)
    .eq('customer_id', id)
    .single()

  if (!file) return notFound('File not found')

  // Only uploader or admin can delete
  if (file.added_by !== appUser.id && !appUser.is_admin) {
    return unauthorized()
  }

  const { error } = await adminClient.from('crm_files').delete().eq('id', fileId)
  if (error) return serverError(error.message)
  return ok({ ok: true })
}
