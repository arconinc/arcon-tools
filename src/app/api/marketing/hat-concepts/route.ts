import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, created, ok, serverError } from '@/lib/api/respond'
import { requireMockupUser } from '@/lib/hat-mockup/guard'
import { isUuid } from '@/lib/hat-mockup/request'
import { conceptError, saveConceptVersion } from '@/lib/hat-concepts/server'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const customerId = req.nextUrl.searchParams.get('customer_id')
  if (!isUuid(customerId)) return badRequest('customer_id required')
  const db = createAdminClient()
  const { data: concepts, error } = await db
    .from('hat_concepts')
    .select('id, customer_id, title, status, current_version, created_at, updated_at')
    .eq('customer_id', customerId)
    .neq('status', 'archived')
    .order('updated_at', { ascending: false })
  if (error) return serverError(error.message)
  const ids = (concepts ?? []).map((c) => c.id)
  const { data: versions } = ids.length
    ? await db.from('hat_concept_versions').select('id, concept_id, version, requirements, catalog_snapshot, rendered_views, created_at').in('concept_id', ids)
    : { data: [] }
  const versionByKey = new Map((versions ?? []).map((v) => [`${v.concept_id}:${v.version}`, v]))
  return ok((concepts ?? []).map((c) => ({ ...c, version: versionByKey.get(`${c.id}:${c.current_version}`) ?? null })))
}

export async function POST(req: NextRequest) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  try {
    return created(await saveConceptVersion({ body, userId: guard.user.id }))
  } catch (err) {
    return serverError(conceptError(err))
  }
}
