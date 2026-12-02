import { describe, it, expect } from 'vitest'
import { parseSupplierPrefs, parseSupplierSort, DEFAULT_SUPPLIER_PREFS } from './supplier-grid-prefs'

describe('supplier grid prefs', () => {
  it('defaults to name A-Z', () => {
    expect(parseSupplierPrefs(null)).toEqual(DEFAULT_SUPPLIER_PREFS)
    expect(parseSupplierSort('bogus', null)).toMatchObject({ column: 'name', dir: 'asc' })
  })
  it('restores saved state', () => {
    const saved = { search: 'x', premier: 'premier', tags: ['t'], sort: { key: 'premier', direction: 'desc' } }
    expect(parseSupplierPrefs(JSON.stringify(saved))).toEqual(saved)
    expect(parseSupplierSort('premier', 'desc')).toMatchObject({ column: 'premier_group_member', dir: 'desc' })
  })
})
