import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/crm/require-user'
import { opportunitySearchFilter } from '@/lib/crm/postgrest'
import { unauthorized, badRequest, serverError, created, ok } from '@/lib/api/respond'
import { stripReadOnly } from '@/lib/api/sanitize'
import { OPPORTUNITY_OWNERS_GROUP_KEY } from '@/lib/groups/constants'
import { OPPORTUNITY_SORTS, parseOpportunitySort } from '@/lib/crm/opportunity-sort'

async function validateOpportunityOwner(adminClient: ReturnType<typeof createAdminClient>, assignedTo: unknown) {
  if (typeof assignedTo !== 'string' || assignedTo.trim() === '') {
    return { valid: false, error: null }
  }

  const { data, error } = await adminClient
    .from('group_memberships')
    .select('id, groups!group_memberships_group_id_fkey!inner(key, is_active), users!group_memberships_user_id_fkey!inner(id, deactivated_at)')
    .eq('user_id', assignedTo)
    .eq('groups.key', OPPORTUNITY_OWNERS_GROUP_KEY)
    .eq('groups.is_active', true)
    .is('users.deactivated_at', null)
    .maybeSingle()

  if (error) return { valid: false, error: error.message }
  return { valid: Boolean(data), error: null }
}

// GET /api/marketing/opportunities?assigned_to=id1,id2&responsible=id1,id2&status=open,won&stage=Send+Quote,Follow+Up&customer_id=&tag_id=id1,id2&search=&page=1&limit=50
// search matches opportunity name or customer name
// Multi-value params: assigned_to, responsible, status, stage, tag_id accept comma-separated lists
export async function GET(req: NextRequest) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const { searchParams } = new URL(req.url)
  const assignedTo = (searchParams.get('assigned_to') ?? '').split(',').filter(Boolean)
  const responsible = (searchParams.get('responsible') ?? '').split(',').filter(Boolean)
  const statuses = (searchParams.get('status') ?? '').split(',').filter(Boolean)
  const stages = (searchParams.get('stage') ?? '').split(',').filter(Boolean)
  const customerId = searchParams.get('customer_id')
  const tagIds = (searchParams.get('tag_id') ?? '').split(',').filter(Boolean)
  const search = searchParams.get('search')?.trim()
  const sort = parseOpportunitySort(searchParams.get('sort'), searchParams.get('dir'))
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10)))
  const from = (page - 1) * limit
  const to = from + limit - 1

  const adminClient = createAdminClient()

  // If filtering by tag, get matching entity IDs first
  let tagFilterIds: string[] | null = null
  if (tagIds.length > 0) {
    const { data: tagRows } = await adminClient
      .from('crm_entity_tags')
      .select('entity_id')
      .in('tag_id', tagIds)
      .eq('entity_type', 'opportunity')
    tagFilterIds = [...new Set((tagRows ?? []).map((r: any) => r.entity_id))]
    if (tagFilterIds.length === 0) {
      return ok({ items: [], total: 0, page, limit, pipeline_total: 0 })
    }
  }

  let searchFilter: string | null = null
  if (search) {
    // ponytail: capped at 200 matching customers to keep the filter URL short; use an RPC/view if broad searches miss rows
    const { data: custRows, error } = await adminClient
      .from('crm_customers')
      .select('id')
      .is('deleted_at', null)
      .ilike('name', `%${search}%`)
      .limit(200)
    if (error) return serverError(error.message)
    searchFilter = opportunitySearchFilter(search, (custRows ?? []).map((c: { id: string }) => c.id))
  }

  const applyFilters = (q: any) => {
    if (assignedTo.length > 0) q = q.in('assigned_to', assignedTo)
    if (responsible.length > 0) q = q.in('responsible_user_id', responsible)
    if (statuses.length === 1) q = q.eq('status', statuses[0])
    else if (statuses.length > 1) q = q.in('status', statuses)
    if (stages.length === 1) q = q.eq('pipeline_stage', stages[0])
    else if (stages.length > 1) q = q.in('pipeline_stage', stages)
    if (customerId) q = q.eq('customer_id', customerId)
    if (tagFilterIds) q = q.in('id', tagFilterIds)
    if (searchFilter) q = q.or(searchFilter)
    return q
  }

  const [countRes, dataRes] = await Promise.all([
    applyFilters(adminClient.from('crm_opportunities').select('*', { count: 'exact', head: true }).is('deleted_at', null)),
    applyFilters(
      adminClient
        .from('crm_opportunities')
        .select('id, name, customer_id, contact_id, assigned_to, responsible_user_id, pipeline_stage, value, probability, status, category, forecast_close_date, closed_at, created_at, updated_at, crm_customers(name), crm_contacts(first_name, last_name)')
        .is('deleted_at', null)
        .order(OPPORTUNITY_SORTS[sort.key], { ascending: sort.dir === 'asc', nullsFirst: false })
        .order('created_at', { ascending: false }) // stable tiebreak
    ).range(from, to),
  ])

  if (dataRes.error) return serverError(dataRes.error.message)

  const total = countRes.count ?? 0
  const rows = (dataRes.data as any[]) ?? []

  // Collect unique user IDs and customer IDs for enrichment
  const userIds = [...new Set(rows.flatMap((o: any) => [o.assigned_to, o.responsible_user_id]).filter(Boolean))]
  const oppIds = rows.map((o: any) => o.id)

  const [usersRes, entityTagsRes] = await Promise.all([
    userIds.length > 0
      ? adminClient.from('users').select('id, display_name').in('id', userIds)
      : Promise.resolve({ data: [] }),
    oppIds.length > 0
      ? adminClient
          .from('crm_entity_tags')
          .select('entity_id, crm_tags(id, name, color)')
          .eq('entity_type', 'opportunity')
          .in('entity_id', oppIds)
      : Promise.resolve({ data: [] }),
  ])

  const usersMap: Record<string, string> = {}
  for (const u of usersRes.data ?? []) usersMap[u.id] = u.display_name

  // Build tags map: entity_id -> CrmTag[]
  const tagsMap: Record<string, any[]> = {}
  for (const row of entityTagsRes.data ?? []) {
    const eid = (row as any).entity_id
    const tag = (row as any).crm_tags
    if (!tagsMap[eid]) tagsMap[eid] = []
    if (tag) tagsMap[eid].push(tag)
  }

  const enriched = rows.map(({ crm_customers, crm_contacts, ...o }: any) => ({
    ...o,
    assigned_user_name: o.assigned_to ? (usersMap[o.assigned_to] ?? null) : null,
    responsible_user_name: o.responsible_user_id ? (usersMap[o.responsible_user_id] ?? null) : null,
    customer_name: crm_customers?.name ?? null,
    contact_name: crm_contacts ? [crm_contacts.first_name, crm_contacts.last_name].filter(Boolean).join(' ') || null : null,
    tags: tagsMap[o.id] ?? [],
  }))

  const pipelineTotal = enriched
    .filter((o: any) => o.status === 'open' && o.value != null)
    .reduce((sum: number, o: any) => sum + (o.value ?? 0), 0)

  return ok({ items: enriched, total, page, limit, pipeline_total: pipelineTotal })
}

// POST /api/marketing/opportunities
export async function POST(req: NextRequest) {
  const appUser = await requireUser()
  if (!appUser) return unauthorized()

  const body = await req.json()
  const { name, customer_id, tag_ids, ...rest } = body
  if (!name?.trim()) return badRequest('Name is required')
  if (!customer_id) return badRequest('customer_id is required')

  const safeRest = stripReadOnly(rest, ['tags', 'assigned_user_name', 'responsible_user_name', 'customer_name', 'closed_at'])

  const adminClient = createAdminClient()

  if (safeRest.assigned_to != null) {
    const { valid, error } = await validateOpportunityOwner(adminClient, safeRest.assigned_to)
    if (error) return serverError(error)
    if (!valid) return badRequest('assigned_to must be an active Opportunity Owner')
  }

  const { data, error } = await adminClient
    .from('crm_opportunities')
    .insert({
      name: name.trim(),
      customer_id,
      ...safeRest,
      created_by: appUser.id,
      status: safeRest.status ?? 'open',
    })
    .select()
    .single()

  if (error) return serverError(error.message)

  // Insert tags if provided
  if (Array.isArray(tag_ids) && tag_ids.length > 0) {
    await adminClient.from('crm_entity_tags').insert(
      tag_ids.map((tid: string) => ({ tag_id: tid, entity_type: 'opportunity', entity_id: data.id }))
    )
  }

  return created(data)
}
