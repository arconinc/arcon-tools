import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'
import { parseNewContact, ilikeExact } from '../validate'

// POST /api/addon/contacts
// Adds a contact to an existing customer (first + last name required, same as The Arc).
// Body: { customer_id, first_name, last_name, email? }. 409 if a contact with that email already exists.
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = parseNewContact(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value
  const admin = createAdminClient()

  const { data: customer } = await admin.from('crm_customers').select('id').eq('id', b.customer_id).is('deleted_at', null).maybeSingle()
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 400 })

  if (b.email) {
    const { data: dup } = await admin
      .from('crm_contacts').select('id, first_name, last_name').ilike('email', ilikeExact(b.email)).is('deleted_at', null).limit(1).maybeSingle()
    if (dup) return NextResponse.json({ error: 'A contact with that email already exists in The Arc.' }, { status: 409 })
  }

  const { data, error } = await admin
    .from('crm_contacts')
    .insert({ ...b, created_by: addonUser.id })
    .select('id, first_name, last_name')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ contact: { id: data.id, name: `${data.first_name} ${data.last_name}` } }, { status: 201 })
}
