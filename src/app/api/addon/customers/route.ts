import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'
import { customerDomainFor } from '../sender-match'

// GET /api/addon/customers?q=acme
// Customer name search for the Gmail Add-On's "find customer" box.
export async function GET(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // strip PostgREST/ILIKE metacharacters so user text can't alter the filter
  const q = (new URL(req.url).searchParams.get('q') ?? '').replace(/[%_,()*\\]/g, ' ').trim()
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
// last name are given, a contact for it. Body: { name, contact?: { first_name, last_name, email? } }
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { name, contact } = await req.json()
  if (!name?.trim()) return NextResponse.json({ error: 'Company name is required' }, { status: 400 })

  const admin = createAdminClient()
  const { data: customer, error } = await admin
    .from('crm_customers')
    .insert({
      name: name.trim(),
      assigned_to: addonUser.id,
      email_domains: customerDomainFor(contact?.email),
      created_by: addonUser.id,
    })
    .select('id, name')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let newContact: { id: string; name: string } | null = null
  let contactError: string | null = null
  if (contact?.first_name?.trim() && contact?.last_name?.trim()) {
    const { data, error: cErr } = await admin
      .from('crm_contacts')
      .insert({
        first_name: contact.first_name.trim(),
        last_name: contact.last_name.trim(),
        email: contact.email?.trim() || null,
        customer_id: customer.id,
        created_by: addonUser.id,
      })
      .select('id, first_name, last_name')
      .single()
    if (cErr) contactError = cErr.message
    else newContact = { id: data.id, name: `${data.first_name} ${data.last_name}` }
  }

  return NextResponse.json({ customer, contact: newContact, contact_error: contactError }, { status: 201 })
}
