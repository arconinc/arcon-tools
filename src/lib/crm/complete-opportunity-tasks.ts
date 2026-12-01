import type { createAdminClient } from '@/lib/supabase/admin'

// A won/lost opportunity has no more follow-up work, so close its open tasks.
// Silent on purpose: no notifications, the board just stops showing them as open.
export async function completeOpenTasksForOpportunity(
  adminClient: ReturnType<typeof createAdminClient>,
  opportunityId: string,
) {
  return adminClient
    .from('crm_tasks')
    .update({ status: 'completed', progress: 100, updated_at: new Date().toISOString() })
    .eq('opportunity_id', opportunityId)
    .neq('status', 'completed')
}
