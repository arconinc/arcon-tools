import { describe, it, expect } from 'vitest'
import { parseGridPrefs, DEFAULT_GRID_PREFS } from './opportunity-grid-prefs'

describe('parseGridPrefs', () => {
  it('defaults to customer ascending with no filters', () => {
    expect(parseGridPrefs(null)).toEqual(DEFAULT_GRID_PREFS)
    expect(parseGridPrefs('not json')).toEqual(DEFAULT_GRID_PREFS)
    expect(DEFAULT_GRID_PREFS.sort).toEqual({ key: 'customer', direction: 'asc' })
  })
  it('restores saved filters and sort', () => {
    const saved = { search: 'hat', status: 'open', stages: ['Send Quote'], responsible: ['u1'], tags: [], sort: { key: 'value', direction: 'desc' } }
    expect(parseGridPrefs(JSON.stringify(saved))).toEqual(saved)
  })
  it('drops unknown sort keys and bad values', () => {
    const got = parseGridPrefs(JSON.stringify({ status: 'bogus', stages: 'x', sort: { key: 'nope', direction: 'desc' } }))
    expect(got.status).toBe('')
    expect(got.stages).toEqual([])
    expect(got.sort).toEqual(DEFAULT_GRID_PREFS.sort)
  })
})
