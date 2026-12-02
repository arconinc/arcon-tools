// Contacts grid: server-side sort keys and the per-user saved filters/sort.
export const CONTACT_SORTS = { name: 'last_name', type: 'type_of_contact', email: 'email', updated: 'updated_at' } as const
export type ContactSortKey = keyof typeof CONTACT_SORTS
export type ContactType = '' | 'Customer' | 'Vendor' | 'Prospect' | 'Partner' | 'Other'

export function parseContactSort(sort: string | null, dir: string | null) {
  const key: ContactSortKey = sort && sort in CONTACT_SORTS ? (sort as ContactSortKey) : 'name'
  return { key, column: CONTACT_SORTS[key], dir: dir === 'desc' ? ('desc' as const) : ('asc' as const) }
}

export type ContactGridPrefs = {
  search: string
  type: ContactType
  tags: string[]
  sort: { key: ContactSortKey; direction: 'asc' | 'desc' }
}

export const DEFAULT_CONTACT_PREFS: ContactGridPrefs = { search: '', type: '', tags: [], sort: { key: 'name', direction: 'asc' } }

export function parseContactPrefs(raw: string | null): ContactGridPrefs {
  let p: any
  try { p = raw ? JSON.parse(raw) : null } catch { p = null }
  if (!p || typeof p !== 'object') return DEFAULT_CONTACT_PREFS
  const k = p.sort?.key
  return {
    search: typeof p.search === 'string' ? p.search : '',
    type: ['Customer', 'Vendor', 'Prospect', 'Partner', 'Other'].includes(p.type) ? p.type : '',
    tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown): t is string => typeof t === 'string') : [],
    sort: typeof k === 'string' && k in CONTACT_SORTS
      ? { key: k as ContactSortKey, direction: p.sort.direction === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_CONTACT_PREFS.sort,
  }
}
