import type { SupabaseClient } from '@supabase/supabase-js'

// A requester's direct manager (users.manager_id), HR and admins may review.
export function canReviewAsManagerOrHr(o: {
  isAdmin: boolean
  isHr: boolean
  callerId: string
  requesterId: string
  requesterManagerId: string | null
}): boolean {
  if (o.callerId === o.requesterId) return o.isAdmin || o.isHr
  return o.isAdmin || o.isHr || (!!o.requesterManagerId && o.requesterManagerId === o.callerId)
}

// Cheap boolean check (count only, no rows) for the nav and page gates.
export async function hasDirectReports(adminClient: SupabaseClient, managerId: string): Promise<boolean> {
  const { count } = await adminClient
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('manager_id', managerId)
    .is('deactivated_at', null)
  return (count ?? 0) > 0
}

export async function getDirectReportIds(adminClient: SupabaseClient, managerId: string): Promise<string[]> {
  const { data } = await adminClient
    .from('users')
    .select('id')
    .eq('manager_id', managerId)
    .is('deactivated_at', null)
  return (data ?? []).map(u => u.id as string)
}
