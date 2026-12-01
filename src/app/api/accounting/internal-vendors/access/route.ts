import * as Sentry from '@sentry/nextjs'
import { getVendorAccess } from '@/lib/internal-vendors/access'
import { createAdminClient } from '@/lib/supabase/admin'
import { logAudit } from '@/lib/audit'
import { badRequest, forbidden, ok, serverError } from '@/lib/api/respond'

// Only the manager (Amy) can see or change who has access.
async function requireManager() {
  const access = await getVendorAccess()
  return access?.canManage ? access : null
}

export async function GET() {
  if (!(await requireManager())) return forbidden()
  const admin = createAdminClient()
  const [users, access] = await Promise.all([
    admin.from('users').select('id, display_name, email').is('deactivated_at', null).order('display_name'),
    admin.from('internal_vendor_access').select('user_id, can_manage'),
  ])
  if (users.error || access.error) {
    Sentry.captureException(users.error ?? access.error)
    return serverError()
  }
  return ok({ users: users.data, access: access.data })
}

async function change(req: Request, grant: boolean) {
  const manager = await requireManager()
  if (!manager) return forbidden()
  const body = await req.json().catch(() => null)
  const userId = body?.user_id
  if (typeof userId !== 'string') return badRequest('user_id is required')

  const table = createAdminClient().from('internal_vendor_access')
  // Managers cannot be removed or demoted here, so the list can't end up unmanageable.
  const { error } = grant
    ? await table.upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
    : await table.delete().eq('user_id', userId).eq('can_manage', false)
  if (error) {
    Sentry.captureException(error)
    return serverError()
  }
  await logAudit({
    userId: manager.userId,
    action: grant ? 'internal_vendor_access_granted' : 'internal_vendor_access_removed',
    details: { target_user_id: userId },
    status: 'success',
  })
  return ok({ success: true })
}

export const POST = (req: Request) => change(req, true)
export const DELETE = (req: Request) => change(req, false)
