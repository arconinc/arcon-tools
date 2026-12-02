import { describe, it, expect } from 'vitest'
import { domainListHas } from './sender-match'

describe('domainListHas', () => {
  it('matches whole domains only', () => {
    expect(domainListHas('a.com, b.gov', 'b.gov')).toBe(true)
    expect(domainListHas('a.com, b.gov', 'a.co')).toBe(false)
    expect(domainListHas('mya.com', 'a.com')).toBe(false)
  })
  it('handles @ prefix, case, null', () => {
    expect(domainListHas('@A.com;b.com', 'a.com')).toBe(true)
    expect(domainListHas(null, 'a.com')).toBe(false)
  })
})
