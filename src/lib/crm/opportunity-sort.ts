// Server-side sort keys for the opportunities grid. Customer is the default when a user hasn't chosen one.
export const OPPORTUNITY_SORTS = {
  customer: 'crm_customers(name)',
  contact: 'crm_contacts(last_name)',
  name: 'name',
  value: 'value',
  status: 'status',
  forecast_close_date: 'forecast_close_date',
  created_at: 'created_at',
} as const

export type OpportunitySortKey = keyof typeof OPPORTUNITY_SORTS

export const DEFAULT_OPPORTUNITY_SORT: { key: OpportunitySortKey; dir: 'asc' | 'desc' } = { key: 'customer', dir: 'asc' }

export function parseOpportunitySort(sort: string | null, dir: string | null) {
  if (!sort || !(sort in OPPORTUNITY_SORTS)) return DEFAULT_OPPORTUNITY_SORT
  return { key: sort as OpportunitySortKey, dir: dir === 'desc' ? ('desc' as const) : ('asc' as const) }
}
