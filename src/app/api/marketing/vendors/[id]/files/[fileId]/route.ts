import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/crm/require-user'
import { unauthorized, notFound, serverError, ok } from '@/lib/api/respond'
import { SUPPLIER_DOCS_BUCKET } from '@/lib/crm/suppliers'

// GET /api/marketing/vendors/[id]/files/[fileId] — open the file (signed URL for private documents)
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { id, fileId } = await params
  const adminClient = createAdminClient()

  const { data: file } = await adminClient
    .from('crm_files')
    .select('url')
    .eq('id', fileId)
    .eq('vendor_id', id)
    .single()

  if (!file) return notFound('File not found')

  const prefix = `${SUPPLIER_DOCS_BUCKET}:`
  // Files attached before the private bucket are plain public URLs.
  if (!file.url.startsWith(prefix)) return NextResponse.redirect(file.url)

  const { data, error } = await adminClient.storage
    .from(SUPPLIER_DOCS_BUCKET)
    .createSignedUrl(file.url.slice(prefix.length), 60)

  if (error || !data) return serverError(error?.message ?? 'Could not open file')
  return NextResponse.redirect(data.signedUrl)
}

// DELETE /api/marketing/vendors/[id]/files/[fileId]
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
    .eq('vendor_id', id)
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
