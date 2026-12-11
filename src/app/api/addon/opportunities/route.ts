import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'

// POST /api/addon/opportunities
// Creates an open opportunity for a customer. Name and customer are required, same as The Arc's
// New Opportunity form. Body: { name, customer_id, contact_id?, responsible_user_id?, category?, value?, description? }
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const b = await req.json()
  if (!b.name?.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  if (!b.customer_id) return NextResponse.json({ error: 'Customer is required' }, { status: 400 })

  const value = b.value === '' || b.value == null ? null : Number(b.value)
  if (value !== null && !Number.isFinite(value)) return NextResponse.json({ error: 'Value must be a number' }, { status: 400 })

  const { data, error } = await createAdminClient()
    .from('crm_opportunities')
    .insert({
      name: b.name.trim(),
      customer_id: b.customer_id,
      contact_id: b.contact_id || null,
      responsible_user_id: b.responsible_user_id || addonUser.id,
      category: b.category || null,
      value,
      description: b.description || null,
      status: 'open',
      created_by: addonUser.id,
    })
    .select('id, name')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ opportunity: data }, { status: 201 })
}
