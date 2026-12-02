import * as Sentry from '@sentry/nextjs'
import { requireSuperAdmin } from '@/lib/internal-vendors/access'
import { createAdminClient } from '@/lib/supabase/admin'
import { logAudit } from '@/lib/audit'
import { badRequest, forbidden, notFound, ok, serverError } from '@/lib/api/respond'

type Context = { params: Promise<{ id: string }> }

// Who a vendor is shared with. Super admins only; the other super admins are never listed
// because they already see everything.
export async function GET(_req: Request, { params }: Context) {
  if (!(await requireSuperAdmin())) return forbidden()
  const { id } = await params
  const db = createAdminClient()
  const [users, supers, grants] = await Promise.all([
    db.from('users').select('id, display_name, email').is('deactivated_at', null).order('display_name'),
    db.from('internal_vendor_access').select('user_id').eq('can_manage', true),
    db.from('internal_vendor_grants').select('user_id').eq('vendor_id', id),
  ])
  const failure = users.error ?? supers.error ?? grants.error
  if (failure) {
    Sentry.captureException(failure)
    return serverError()
  }
  const skip = new Set((supers.data ?? []).map(s => s.user_id))
  const shared = new Set((grants.data ?? []).map(g => g.user_id))
  return ok({
    people: (users.data ?? [])
      .filter(u => !skip.has(u.id))
      .map(u => ({ id: u.id, name: u.display_name || u.email, shared: shared.has(u.id) })),
  })
}

async function change(req: Request, { params }: Context, grant: boolean) {
  const admin = await requireSuperAdmin()
  if (!admin) return forbidden()
  const { id } = await params
  const body = await req.json().catch(() => null)
  const userId = body?.user_id
  if (typeof userId !== 'string') return badRequest('user_id is required')

  const db = createAdminClient()
  if (grant) {
    const [vendor, user] = await Promise.all([
      db.from('internal_vendors').select('id').eq('id', id).is('deleted_at', null).maybeSingle(),
      db.from('users').select('id').eq('id', userId).is('deactivated_at', null).maybeSingle(),
    ])
    if (!vendor.data) return notFound()
    if (!user.data) return badRequest('That person is not an active user')
  }

  const { error } = grant
    ? await db.from('internal_vendor_grants').upsert(
        { vendor_id: id, user_id: userId, granted_by: admin.userId },
        { onConflict: 'vendor_id,user_id', ignoreDuplicates: true },
      )
    : await db.from('internal_vendor_grants').delete().eq('vendor_id', id).eq('user_id', userId)
  if (error) {
    Sentry.captureException(error)
    return serverError()
  }
  await logAudit({
    userId: admin.userId,
    action: grant ? 'internal_vendor_shared' : 'internal_vendor_unshared',
    details: { vendor_id: id, target_user_id: userId },
    status: 'success',
  })
  return ok({ success: true })
}

export const POST = (req: Request, ctx: Context) => change(req, ctx, true)
export const DELETE = (req: Request, ctx: Context) => change(req, ctx, false)
