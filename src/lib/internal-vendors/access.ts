import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export interface VendorAccess {
  userId: string
  // Amy and Aaron: see every vendor and decide who else sees one.
  superAdmin: boolean
  // Vendors shared with this person. Ignored for super admins.
  vendorIds: string[]
}

export const canViewVendor = (access: VendorAccess, vendorId: string) =>
  access.superAdmin || access.vendorIds.includes(vendorId)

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

  const [{ data: row }, { data: grants }] = await Promise.all([
    admin.from('internal_vendor_access').select('can_manage').eq('user_id', dbUser.id).maybeSingle(),
    admin.from('internal_vendor_grants').select('vendor_id').eq('user_id', dbUser.id),
  ])
  const superAdmin = row?.can_manage === true
  const vendorIds = (grants ?? []).map(g => g.vendor_id as string)
  return superAdmin || vendorIds.length > 0 ? { userId: dbUser.id, superAdmin, vendorIds } : null
}

export async function requireSuperAdmin(): Promise<VendorAccess | null> {
  const access = await getVendorAccess()
  return access?.superAdmin ? access : null
}
