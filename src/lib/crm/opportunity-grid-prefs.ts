import { DEFAULT_OPPORTUNITY_SORT, OPPORTUNITY_SORTS, type OpportunitySortKey } from './opportunity-sort'

export type OpportunityGridPrefs = {
  search: string
  status: '' | 'open' | 'won' | 'lost' | 'stalled'
  stages: string[]
  responsible: string[]
  tags: string[]
  sort: { key: OpportunitySortKey; direction: 'asc' | 'desc' }
}

export const DEFAULT_GRID_PREFS: OpportunityGridPrefs = {
  search: '', status: '', stages: [], responsible: [], tags: [],
  sort: { key: DEFAULT_OPPORTUNITY_SORT.key, direction: DEFAULT_OPPORTUNITY_SORT.dir },
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Reads saved grid preferences defensively; anything missing or malformed falls back to the default (customer A-Z). */
export function parseGridPrefs(raw: string | null): OpportunityGridPrefs {
  let p: any
  try { p = raw ? JSON.parse(raw) : null } catch { p = null }
  if (!p || typeof p !== 'object') return DEFAULT_GRID_PREFS
  const sortKey = p.sort?.key
  return {
    search: typeof p.search === 'string' ? p.search : '',
    status: ['open', 'won', 'lost', 'stalled'].includes(p.status) ? p.status : '',
    stages: strings(p.stages),
    responsible: strings(p.responsible),
    tags: strings(p.tags),
    sort: sortKey in OPPORTUNITY_SORTS
      ? { key: sortKey, direction: p.sort.direction === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_GRID_PREFS.sort,
  }
}
