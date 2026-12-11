import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'
import { customerDomainFor } from '../sender-match'
import { parseNewCustomer, ilikeExact } from '../validate'

// GET /api/addon/customers?q=acme
// Customer name search for the Gmail Add-On's "find customer" box.
export async function GET(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // strip PostgREST/ILIKE metacharacters so user text can't alter the filter
  const params = new URL(req.url).searchParams
  // ?exact=Name returns the customer(s) whose name is exactly that (case-insensitive), no 8-row cap issues.
  const exact = (params.get('exact') ?? '').trim()
  if (exact) {
    const { data, error } = await createAdminClient()
      .from('crm_customers').select('id, name, billing_city, billing_state').is('deleted_at', null).ilike('name', ilikeExact(exact)).limit(5)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ customers: data ?? [] })
  }
  const q = (params.get('q') ?? '').replace(/[%_,()*\\]/g, ' ').trim()
  if (q.length < 2) return NextResponse.json({ customers: [] })

  const { data, error } = await createAdminClient()
    .from('crm_customers')
    .select('id, name')
    .is('deleted_at', null)
    .ilike('name', `%${q}%`)
    .order('name', { ascending: true })
    .limit(8)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ customers: data ?? [] })
}

// POST /api/addon/customers
// Creates a customer (name required, same as The Arc's New Customer form) and, when both first and
// last name are given, a contact for it. Body: { name, assigned_to?, contact?: { first_name, last_name, email? } }
// 409 when a customer with that name already exists (so a double-tap can't create two).
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = parseNewCustomer(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { name, assigned_to, contact, force } = parsed.value

  const admin = createAdminClient()

  // A same-name customer is refused unless the user confirmed (force) that it is a different company.
  const { data: dup } = force ? { data: null } : await admin
    .from('crm_customers').select('id, name').is('deleted_at', null).ilike('name', ilikeExact(name)).limit(1).maybeSingle()
  if (dup) return NextResponse.json({ error: `A customer named "${dup.name}" already exists. Search for it and link it.`, customer: dup }, { status: 409 })

  let ownerId = addonUser.id
  if (assigned_to && assigned_to !== addonUser.id) {
    const { data: u } = await admin.from('users').select('id').eq('id', assigned_to).is('deactivated_at', null).maybeSingle()
    if (!u) return NextResponse.json({ error: 'Assigned user is not active' }, { status: 400 })
    ownerId = u.id
  }

  const { data: customer, error } = await admin
    .from('crm_customers')
    .insert({ name, assigned_to: ownerId, email_domains: customerDomainFor(contact?.email), created_by: addonUser.id })
    .select('id, name')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let newContact: { id: string; name: string } | null = null
  let contactError: string | null = null
  if (contact) {
    const { data: existing } = contact.email
      ? await admin.from('crm_contacts').select('id').ilike('email', ilikeExact(contact.email)).is('deleted_at', null).limit(1).maybeSingle()
      : { data: null }
    if (existing) {
      contactError = 'a contact with that email already exists in The Arc'
    } else {
      const { data, error: cErr } = await admin
        .from('crm_contacts')
        .insert({ ...contact, customer_id: customer.id, created_by: addonUser.id })
        .select('id, first_name, last_name')
        .single()
      if (cErr) contactError = cErr.message
      else newContact = { id: data.id, name: `${data.first_name} ${data.last_name}` }
    }
  }

  return NextResponse.json({ customer, contact: newContact, contact_error: contactError }, { status: 201 })
}
