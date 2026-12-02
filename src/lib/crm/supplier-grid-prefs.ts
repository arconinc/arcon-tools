// Suppliers grid: server-side sort keys and the per-user saved filters/sort.
export const SUPPLIER_SORTS = { name: 'name', phone: 'phone', website: 'website', preferred: 'preferred_supplier', premier: 'premier_group_member' } as const
export type SupplierSortKey = keyof typeof SUPPLIER_SORTS
export type PremierFilter = '' | 'premier'

export function parseSupplierSort(sort: string | null, dir: string | null) {
  const key: SupplierSortKey = sort && sort in SUPPLIER_SORTS ? (sort as SupplierSortKey) : 'name'
  return { key, column: SUPPLIER_SORTS[key], dir: dir === 'desc' ? ('desc' as const) : ('asc' as const) }
}

export type SupplierGridPrefs = {
  search: string
  premier: PremierFilter
  tags: string[]
  sort: { key: SupplierSortKey; direction: 'asc' | 'desc' }
}

export const DEFAULT_SUPPLIER_PREFS: SupplierGridPrefs = { search: '', premier: '', tags: [], sort: { key: 'name', direction: 'asc' } }

export function parseSupplierPrefs(raw: string | null): SupplierGridPrefs {
  let p: any
  try { p = raw ? JSON.parse(raw) : null } catch { p = null }
  if (!p || typeof p !== 'object') return DEFAULT_SUPPLIER_PREFS
  const k = p.sort?.key
  return {
    search: typeof p.search === 'string' ? p.search : '',
    premier: p.premier === 'premier' ? 'premier' : '',
    tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown): t is string => typeof t === 'string') : [],
    sort: typeof k === 'string' && k in SUPPLIER_SORTS
      ? { key: k as SupplierSortKey, direction: p.sort.direction === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_SUPPLIER_PREFS.sort,
  }
}
