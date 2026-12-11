import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAddonUser } from '../auth'
import { findSenderMatch } from '../sender-match'
import { normalizeEmails } from '../validate'

// GET /api/addon/lookup?email=someone@company.com
// Matches a sender to a CRM contact (exact email) or customer (email_domains).
export async function GET(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const email = new URL(req.url).searchParams.get('email')?.trim().toLowerCase()
  if (!email) return NextResponse.json({ error: 'email is required' }, { status: 400 })

  const match = await findSenderMatch(createAdminClient(), email)
  return NextResponse.json(match)
}

// POST /api/addon/lookup  { emails: string[] }
// Batch version for the "People in this thread" list: one { email, contact, customer, matchedBy } per address.
export async function POST(req: NextRequest) {
  const addonUser = await requireAddonUser(req)
  if (!addonUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const emails = normalizeEmails((await req.json().catch(() => null))?.emails)
  const admin = createAdminClient()
  const matches = await Promise.all(emails.map(async (email) => ({ email, ...(await findSenderMatch(admin, email)) })))
  return NextResponse.json({ matches })
}
