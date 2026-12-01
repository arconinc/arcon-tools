import * as Sentry from '@sentry/nextjs'
import { getVendorAccess } from '@/lib/internal-vendors/access'
import { toRow } from '@/lib/internal-vendors/fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, created, forbidden, ok, serverError } from '@/lib/api/respond'

// The list never includes logins. Those come one vendor at a time from [id].
export async function GET() {
  if (!(await getVendorAccess())) return forbidden()
  const { data, error } = await createAdminClient()
    .from('internal_vendors').select('id, name, website, account_number, updated_at').is('deleted_at', null).order('name')
  if (error) {
    Sentry.captureException(error)
    return serverError()
  }
  return ok(data)
}

export async function POST(req: Request) {
  if (!(await getVendorAccess())) return forbidden()
  const row = toRow(await req.json().catch(() => null), true)
  if (!row) return badRequest('Vendor name is required')
  const { data, error } = await createAdminClient()
    .from('internal_vendors').insert(row).select('id').single()
  if (error) {
    Sentry.captureException(error)
    return serverError()
  }
  return created(data)
}
