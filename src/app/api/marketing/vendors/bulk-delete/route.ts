import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/crm/require-user'
import { unauthorized, badRequest, serverError, ok } from '@/lib/api/respond'

// POST /api/marketing/vendors/bulk-delete { ids } — soft delete
export async function POST(req: NextRequest) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { ids } = await req.json()
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || !ids.every((id) => typeof id === 'string')) {
    return badRequest('ids must be a list of 1 to 200 supplier ids')
  }

  const { error } = await createAdminClient()
    .from('crm_vendors')
    .update({ deleted_at: new Date().toISOString() })
    .in('id', ids)

  if (error) return serverError(error.message)
  return ok({ ok: true })
}
