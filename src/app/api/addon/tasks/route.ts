import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { OPPORTUNITY_OWNERS_GROUP_KEY } from '@/lib/groups/constants'
import { requireAddonUser } from '../auth'
import { ilikeExact, sameTask } from '../validate'

// POST /api/addon/tasks
// Creates a CRM task on behalf of the authenticated Gmail Add-On user.
// Optional: customer_id, contact_id link the task; `opportunity` ({ name, assigned_to, category?, value? })
// also creates an opportunity for customer_id and links the task to it.
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { title, description, assigned_to, category, priority, due_date, customer_id, contact_id, opportunity } = body

  if (!title?.trim()) {
    return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  let opportunityId: string | null = null
  if (opportunity) {
    if (!opportunity.name?.trim()) return NextResponse.json({ error: 'Opportunity name is required' }, { status: 400 })
    if (!customer_id) return NextResponse.json({ error: 'An opportunity needs a matched customer' }, { status: 400 })

    const ownerId = opportunity.assigned_to ?? addonUser.id
    const { data: member, error: memberErr } = await adminClient
      .from('group_memberships')
      .select('id, groups!group_memberships_group_id_fkey!inner(key, is_active), users!group_memberships_user_id_fkey!inner(id, deactivated_at)')
      .eq('user_id', ownerId)
      .eq('groups.key', OPPORTUNITY_OWNERS_GROUP_KEY)
      .eq('groups.is_active', true)
      .is('users.deactivated_at', null)
      .maybeSingle()
    if (memberErr) return NextResponse.json({ error: memberErr.message }, { status: 500 })
    if (!member) return NextResponse.json({ error: 'Opportunity owner must be an active Opportunity Owner' }, { status: 400 })

    const { data: opp, error: oppErr } = await adminClient
      .from('crm_opportunities')
      .insert({
        name: opportunity.name.trim(),
        customer_id,
        contact_id: contact_id ?? null,
        assigned_to: ownerId,
        responsible_user_id: ownerId, // so it shows under Responsible on the pipeline, like web-created ones
        category: opportunity.category || null,
        value: opportunity.value ?? null,
        status: 'open',
        created_by: addonUser.id,
      })
      .select('id')
      .single()
    if (oppErr) return NextResponse.json({ error: oppErr.message }, { status: 500 })
    opportunityId = opp.id
  }

  // Double-tap guard: the same save (title, text and links) from the same user within 2 minutes returns
  // the task already made, flagged `duplicate`. A different email with the same subject still creates a task.
  if (!opportunityId) {
    const since = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    const { data: recent } = await adminClient
      .from('crm_tasks').select('id, title, description, customer_id, contact_id, assigned_to, priority, due_date')
      .eq('created_by', addonUser.id).ilike('title', ilikeExact(title.trim())).gte('created_at', since)
      .limit(5)
    const incoming = {
      description: description ?? null, customer_id: customer_id ?? null, contact_id: customer_id ? null : (contact_id ?? null),
      assigned_to: assigned_to ?? addonUser.id, priority: priority ?? 'medium', due_date: due_date ?? null,
    }
    const repeat = (recent ?? []).find((t) => sameTask(t, incoming))
    if (repeat) return NextResponse.json({ task: { id: repeat.id, title: repeat.title }, opportunity_id: null, duplicate: true }, { status: 200 })
  }

  const { data, error } = await adminClient
    .from('crm_tasks')
    .insert({
      title: title.trim(),
      description: description ?? null,
      assigned_to: assigned_to ?? addonUser.id,
      task_owner: addonUser.id,
      category: category ?? 'To Do General',
      priority: priority ?? 'medium',
      due_date: due_date ?? null,
      status: 'not_started',
      progress: 0,
      created_by: addonUser.id,
      // single link per task: opportunity > customer > contact (matches how the task board displays it)
      opportunity_id: opportunityId,
      customer_id: opportunityId ? null : (customer_id ?? null),
      contact_id: opportunityId || customer_id ? null : (contact_id ?? null),
    })
    .select('id, title')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ task: data, opportunity_id: opportunityId }, { status: 201 })
}
