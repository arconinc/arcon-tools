import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export interface VendorAccess {
  userId: string
  canManage: boolean
}

// Deliberately uses the signed-in user only: no admin bypass, and impersonation is ignored,
// so nobody gets in by being an admin or by impersonating someone on the list.
export async function getVendorAccess(): Promise<VendorAccess | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const admin = createAdminClient()
  const { data: dbUser } = await admin
    .from('users').select('id, deactivated_at').eq('google_id', user.id).maybeSingle()
  if (!dbUser || dbUser.deactivated_at) return null

  const { data: row } = await admin
    .from('internal_vendor_access').select('can_manage').eq('user_id', dbUser.id).maybeSingle()
  return row ? { userId: dbUser.id, canManage: row.can_manage } : null
}
