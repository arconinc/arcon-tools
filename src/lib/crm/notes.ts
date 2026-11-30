import * as Sentry from '@sentry/nextjs'
import type { createAdminClient } from '@/lib/supabase/admin'

export type CrmNote = { id: string; title: string | null; body: string | null; created_at: string; author: string | null }

/** Notes on one customer or contact, newest first. Call only after auth: crm_notes has no RLS policies. */
export async function fetchNotes(db: ReturnType<typeof createAdminClient>, column: 'customer_id' | 'contact_id', id: string): Promise<CrmNote[]> {
  const { data, error } = await db
    .from('crm_notes')
    .select('id, title, body, created_at, original_author_name, users(display_name)')
    .eq(column, id)
    .order('created_at', { ascending: false })
  // A notes failure shouldn't take down the whole record page.
  if (error) Sentry.captureException(new Error(error.message))
  return (data ?? []).map((n: any) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    created_at: n.created_at,
    author: n.original_author_name ?? n.users?.display_name ?? null,
  }))
}
