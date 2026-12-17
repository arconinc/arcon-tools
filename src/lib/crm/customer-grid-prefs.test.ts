import { describe, it, expect } from 'vitest'
import { parseCustomerPrefs, parseCustomerSort, DEFAULT_CUSTOMER_PREFS } from './customer-grid-prefs'

describe('customer grid prefs', () => {
  it('defaults to Active, name A-Z', () => {
    expect(parseCustomerPrefs(null)).toEqual(DEFAULT_CUSTOMER_PREFS)
    expect(parseCustomerSort('bogus', 'desc')).toMatchObject({ column: 'name', dir: 'desc' })
  })
  it('sorts by owner name', () => {
    expect(parseCustomerSort('owner', 'asc')).toMatchObject({ column: 'owner(display_name)', dir: 'asc' })
  })
  it('drops bad reps values', () => {
    expect(parseCustomerPrefs('{"reps":"x"}').reps).toEqual([])
    expect(parseCustomerPrefs('{"reps":["a",1]}').reps).toEqual(['a'])
  })
  it('keeps a saved All status and sort', () => {
    const saved = { search: 'x', status: '', tags: ['t'], reps: ['team:dream_team'], sort: { key: 'updated', direction: 'desc' } }
    expect(parseCustomerPrefs(JSON.stringify(saved))).toEqual(saved)
    expect(parseCustomerSort('updated', 'desc')).toMatchObject({ column: 'updated_at', dir: 'desc' })
  })
})
