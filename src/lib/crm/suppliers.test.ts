import { describe, expect, it } from 'vitest'
import { applyVendorFilters, normalizeWebsite, validateSupplier } from './suppliers'

const base = { name: '3M', website: '3m.com' }

describe('validateSupplier', () => {
  it('requires only name and website', () => {
    expect(validateSupplier(base)).toBeNull()
    expect(validateSupplier({ ...base, name: ' ' })).toMatch(/name/)
    expect(validateSupplier({ ...base, website: null })).toMatch(/Website/)
  })

  it('checks formats of changed values only', () => {
    const messy = { ...base, orders_email: 'a@x.com (before 2pm)', phone: 'ext 12' }
    expect(validateSupplier(messy, messy)).toBeNull()
    expect(validateSupplier(messy, base)).toMatch(/orders email/)
    expect(validateSupplier({ ...base, phone: '123' })).toMatch(/phone/)
  })
})

describe('normalizeWebsite', () => {
  it('adds a scheme once', () => {
    expect(normalizeWebsite('3m.com')).toBe('https://3m.com')
    expect(normalizeWebsite('http://3m.com')).toBe('http://3m.com')
    expect(normalizeWebsite('')).toBe('')
  })
})

describe('applyVendorFilters', () => {
  function recorder() {
    const calls: unknown[][] = []
    const q: Record<string, (...args: unknown[]) => unknown> = {}
    for (const m of ['is', 'ilike', 'eq', 'contains', 'in']) q[m] = (...args) => { calls.push([m, ...args]); return q }
    return { q, calls }
  }

  it('always hides deleted suppliers and applies the premier filter', () => {
    const plain = recorder()
    applyVendorFilters(plain.q, {})
    expect(plain.calls).toEqual([['is', 'deleted_at', null]])

    const premier = recorder()
    applyVendorFilters(premier.q, { premier: true })
    expect(premier.calls).toContainEqual(['eq', 'premier_group_member', true])
  })
})
