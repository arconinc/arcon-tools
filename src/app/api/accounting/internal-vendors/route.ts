import * as Sentry from '@sentry/nextjs'
import { getVendorAccess, requireSuperAdmin } from '@/lib/internal-vendors/access'
import { toRow } from '@/lib/internal-vendors/fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, created, forbidden, ok, serverError } from '@/lib/api/respond'

// The list never includes logins. Those come one vendor at a time from [id].
// Super admins get every vendor; everyone else gets only the vendors shared with them.
export async function GET() {
  const access = await getVendorAccess()
  if (!access) return forbidden()
  const db = createAdminClient()

  let query = db.from('internal_vendors').select('id, name, website, account_number, updated_at').is('deleted_at', null).order('name')
  if (!access.superAdmin) query = query.in('id', access.vendorIds)

  const [vendors, admins, grants] = await Promise.all([
    query,
    db.from('internal_vendor_access').select('user_id').eq('can_manage', true),
    access.superAdmin ? db.from('internal_vendor_grants').select('vendor_id') : Promise.resolve({ data: [], error: null }),
  ])
  const adminIds = (admins.data ?? []).map(a => a.user_id as string)
  const names = await db.from('users').select('display_name, email').in('id', adminIds)
  const failure = vendors.error ?? admins.error ?? grants.error ?? names.error
  if (failure) {
    Sentry.captureException(failure)
    return serverError()
  }

  const shared = new Map<string, number>()
  for (const g of grants.data ?? []) shared.set(g.vendor_id, (shared.get(g.vendor_id) ?? 0) + 1)
  return ok({
    vendors: (vendors.data ?? []).map(v => access.superAdmin ? { ...v, shared_count: shared.get(v.id) ?? 0 } : v),
    admins: (names.data ?? []).map(u => u.display_name || u.email),
  })
}

export async function POST(req: Request) {
  if (!(await requireSuperAdmin())) return forbidden()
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
