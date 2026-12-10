import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { userHasAccessGroup } from '@/lib/auth/group-access'
import { getDirectReportIds } from '@/lib/auth/manager-access'

// GET /api/hr/pto/review — HR/admin: all PTO requests; managers: their direct reports'
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createAdminClient()
  const { data: dbUser } = await adminClient
    .from('users')
    .select('id, is_admin')
    .eq('google_id', user.id)
    .single()
  if (!dbUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // HR/admin see everything; managers see only their direct reports' requests
  let reportIds: string[] | null = null
  const isHr = dbUser.is_admin || await userHasAccessGroup(adminClient, dbUser.id, ['access:hr_access'])
  if (!isHr) {
    reportIds = await getDirectReportIds(adminClient, dbUser.id)
    if (reportIds.length === 0) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let query = adminClient
    .from('pto_requests')
    .select('*, users!user_id(display_name, email, avatar_url)')
    .order('created_at', { ascending: false })
  if (reportIds) query = query.in('user_id', reportIds)
  const { data, error } = await query

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ requests: data ?? [] })
}
