import { describe, it, expect } from 'vitest'
import { parseContactPrefs, parseContactSort, DEFAULT_CONTACT_PREFS } from './contact-grid-prefs'

describe('contact grid prefs', () => {
  it('defaults to name A-Z, all types', () => {
    expect(parseContactPrefs(null)).toEqual(DEFAULT_CONTACT_PREFS)
    expect(parseContactSort('bogus', null)).toMatchObject({ column: 'last_name', dir: 'asc' })
  })
  it('restores saved state and drops bad values', () => {
    const saved = { search: 'a', type: 'Vendor', tags: ['t'], sort: { key: 'email', direction: 'desc' } }
    expect(parseContactPrefs(JSON.stringify(saved))).toEqual(saved)
    expect(parseContactPrefs(JSON.stringify({ type: 'x', sort: { key: 'no' } }))).toEqual(DEFAULT_CONTACT_PREFS)
  })
})
