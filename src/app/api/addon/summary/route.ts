import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'

// GET /api/addon/summary
// Counts for the add-on home card: the caller's open tasks and open opportunities, and all CRM contacts.
// Same filters as My Tasks / the pipeline: tasks not completed, opportunities open, soft-deleted rows excluded.
export async function GET(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const head = { count: 'exact' as const, head: true }
  const [tasks, opps, contacts] = await Promise.all([
    admin.from('crm_tasks').select('*', head).eq('assigned_to', addonUser.id).neq('status', 'completed'),
    admin.from('crm_opportunities').select('*', head).is('deleted_at', null).eq('status', 'open')
      .or(`assigned_to.eq.${addonUser.id},responsible_user_id.eq.${addonUser.id}`),
    admin.from('crm_contacts').select('*', head).is('deleted_at', null),
  ])
  const error = tasks.error || opps.error || contacts.error
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({
    name: addonUser.display_name,
    tasks: tasks.count ?? 0,
    opportunities: opps.count ?? 0,
    contacts: contacts.count ?? 0,
  })
}
