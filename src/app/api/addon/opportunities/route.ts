import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'
import { parseNewOpportunity, ilikeExact } from '../validate'

// POST /api/addon/opportunities
// Creates an open opportunity for a customer. Name and customer are required, same as The Arc's
// New Opportunity form (which also sets User Responsible, not the Opportunity Owner).
// Body: { name, customer_id, contact_id?, responsible_user_id?, category?, value?, description? }
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = parseNewOpportunity(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value
  const admin = createAdminClient()

  const { data: customer } = await admin.from('crm_customers').select('id').eq('id', b.customer_id).is('deleted_at', null).maybeSingle()
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 400 })

  if (b.contact_id) {
    const { data: contact } = await admin
      .from('crm_contacts').select('id').eq('id', b.contact_id).eq('customer_id', b.customer_id).is('deleted_at', null).maybeSingle()
    if (!contact) return NextResponse.json({ error: 'Contact does not belong to this customer' }, { status: 400 })
  }

  const responsibleId = b.responsible_user_id ?? addonUser.id
  const { data: responsible } = await admin.from('users').select('id').eq('id', responsibleId).is('deactivated_at', null).maybeSingle()
  if (!responsible) return NextResponse.json({ error: 'User Responsible is not an active user' }, { status: 400 })

  // Double-tap guard: same name, customer and creator within the last 2 minutes returns the existing one.
  const since = new Date(Date.now() - 2 * 60 * 1000).toISOString()
  const { data: recent } = await admin
    .from('crm_opportunities').select('id, name')
    .eq('customer_id', b.customer_id).eq('created_by', addonUser.id).ilike('name', ilikeExact(b.name)).gte('created_at', since)
    .limit(1).maybeSingle()
  if (recent) return NextResponse.json({ opportunity: recent, duplicate: true }, { status: 200 })

  const { data, error } = await admin
    .from('crm_opportunities')
    .insert({ ...b, responsible_user_id: responsibleId, status: 'open', created_by: addonUser.id })
    .select('id, name')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ opportunity: data }, { status: 201 })
}
