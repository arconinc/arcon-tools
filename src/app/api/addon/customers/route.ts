import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'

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
