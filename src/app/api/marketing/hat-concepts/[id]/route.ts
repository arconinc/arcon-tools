import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { badRequest, notFound, ok, serverError } from '@/lib/api/respond'
import { requireMockupUser } from '@/lib/hat-mockup/guard'
import { isUuid } from '@/lib/hat-mockup/request'
import { conceptError, duplicateConcept, loadConcept } from '@/lib/hat-concepts/server'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const { id } = await params
  if (!isUuid(id)) return badRequest('Invalid concept id')
  const concept = await loadConcept(id)
  if (!concept) return notFound('Concept not found')
  const { data: history } = await createAdminClient()
    .from('hat_concept_versions')
    .select('id, version, requirements, catalog_snapshot, rendered_views, notes, created_by, created_at')
    .eq('concept_id', id)
    .order('version', { ascending: false })
  return ok({ ...concept, history: history ?? [] })
}

export async function POST(req: NextRequest, { params }: Params) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const { id } = await params
  if (!isUuid(id)) return badRequest('Invalid concept id')
  const body = await req.json().catch(() => ({}))
  if (body.action !== 'duplicate') return badRequest('Unknown concept action')
  try {
    return ok(await duplicateConcept(id, guard.user.id))
  } catch (err) {
    return serverError(conceptError(err))
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const { id } = await params
  if (!isUuid(id)) return badRequest('Invalid concept id')
  const body = await req.json().catch(() => ({}))
  const allowed = ['draft', 'ready_to_share', 'email_sent', 'revised', 'archived']
  if (!allowed.includes(body.status)) return badRequest('Invalid concept status')
  const { data, error } = await createAdminClient()
    .from('hat_concepts')
    .update({ status: body.status, updated_by: guard.user.id, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, status')
    .maybeSingle()
  if (error) return serverError(error.message)
  return data ? ok(data) : notFound('Concept not found')
}
