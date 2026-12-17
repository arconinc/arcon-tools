// Customers grid: server-side sort keys and the per-user saved filters/sort.
export const CUSTOMER_SORTS = { name: 'name', status: 'client_status', phone: 'phone', updated: 'updated_at', owner: 'owner(display_name)' } as const
export type CustomerSortKey = keyof typeof CUSTOMER_SORTS

export function parseCustomerSort(sort: string | null, dir: string | null) {
  const key: CustomerSortKey = sort && sort in CUSTOMER_SORTS ? (sort as CustomerSortKey) : 'name'
  return { key, column: CUSTOMER_SORTS[key], dir: dir === 'desc' ? ('desc' as const) : ('asc' as const) }
}

export type CustomerGridPrefs = {
  search: string
  status: '' | 'Active' | 'Prospective' | 'Former'
  tags: string[]
  reps: string[]
  sort: { key: CustomerSortKey; direction: 'asc' | 'desc' }
}

export const DEFAULT_CUSTOMER_PREFS: CustomerGridPrefs = { search: '', status: 'Active', tags: [], reps: [], sort: { key: 'name', direction: 'asc' } }

export function parseCustomerPrefs(raw: string | null): CustomerGridPrefs {
  let p: any
  try { p = raw ? JSON.parse(raw) : null } catch { p = null }
  if (!p || typeof p !== 'object') return DEFAULT_CUSTOMER_PREFS
  const k = p.sort?.key
  return {
    search: typeof p.search === 'string' ? p.search : '',
    // '' (All) is a valid saved choice; only a missing/invalid value falls back to Active.
    status: ['', 'Active', 'Prospective', 'Former'].includes(p.status) ? p.status : 'Active',
    tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown): t is string => typeof t === 'string') : [],
    reps: Array.isArray(p.reps) ? p.reps.filter((r: unknown): r is string => typeof r === 'string') : [],
    sort: typeof k === 'string' && k in CUSTOMER_SORTS
      ? { key: k as CustomerSortKey, direction: p.sort.direction === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_CUSTOMER_PREFS.sort,
  }
}
