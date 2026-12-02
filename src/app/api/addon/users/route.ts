import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { OPPORTUNITY_OWNERS_GROUP_KEY } from '@/lib/groups/constants'
import { requireAddonUser } from '../auth'

// GET /api/addon/users
// Returns the user list for the assignee dropdown in the Gmail Add-On.
export async function GET(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createAdminClient()
  const { data, error } = await adminClient
    .from('users')
    .select('id, display_name, email')
    .is('deactivated_at', null)
    .order('display_name', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data: owners } = await adminClient
    .from('group_memberships')
    .select('user_id, groups!group_memberships_group_id_fkey!inner(key, is_active)')
    .eq('groups.key', OPPORTUNITY_OWNERS_GROUP_KEY)
    .eq('groups.is_active', true)
  const ownerIds = new Set((owners ?? []).map((o: { user_id: string }) => o.user_id))

  return NextResponse.json({
    users: data ?? [],
    owners: (data ?? []).filter((u: { id: string }) => ownerIds.has(u.id)),
    currentUserId: addonUser.id,
  })
}
