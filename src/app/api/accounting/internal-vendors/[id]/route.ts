import * as Sentry from '@sentry/nextjs'
import { getVendorAccess } from '@/lib/internal-vendors/access'
import { reveal, toRow } from '@/lib/internal-vendors/fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, forbidden, notFound, ok, serverError } from '@/lib/api/respond'

type Context = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Context) {
  if (!(await getVendorAccess())) return forbidden()
  const { id } = await params
  const { data } = await createAdminClient()
    .from('internal_vendors').select('*').eq('id', id).is('deleted_at', null).maybeSingle()
  if (!data) return notFound()
  const { username_enc, password_enc, ...vendor } = data
  try {
    const res = ok({ ...vendor, username: reveal(username_enc), password: reveal(password_enc) })
    // Decrypted logins must not be kept in any cache.
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch (err) {
    Sentry.captureException(err)
    return serverError('Could not read the saved login')
  }
}

async function update(id: string, row: Record<string, unknown>) {
  const { data, error } = await createAdminClient()
    .from('internal_vendors')
    .update({ ...row, updated_at: new Date().toISOString() })
    .eq('id', id).is('deleted_at', null).select('id').maybeSingle()
  if (error) {
    Sentry.captureException(error)
    return serverError()
  }
  return data ? ok(data) : notFound()
}

export async function PATCH(req: Request, { params }: Context) {
  if (!(await getVendorAccess())) return forbidden()
  const row = toRow(await req.json().catch(() => null), false)
  if (!row) return badRequest('Vendor name is required')
  return update((await params).id, row)
}

export async function DELETE(_req: Request, { params }: Context) {
  if (!(await getVendorAccess())) return forbidden()
  return update((await params).id, { deleted_at: new Date().toISOString() })
}
