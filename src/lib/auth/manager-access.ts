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

export async function getDirectReportIds(adminClient: SupabaseClient, managerId: string): Promise<string[]> {
  const { data } = await adminClient
    .from('users')
    .select('id')
    .eq('manager_id', managerId)
    .is('deactivated_at', null)
  return (data ?? []).map(u => u.id as string)
}
