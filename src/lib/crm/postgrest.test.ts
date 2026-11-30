import { describe, expect, it } from 'vitest'
import { opportunitySearchFilter } from './postgrest'

describe('opportunitySearchFilter', () => {
  it('matches name only when no customers match', () => {
    expect(opportunitySearchFilter('acme', [])).toBe('name.ilike."%acme%"')
  })

  it('also matches by customer', () => {
    expect(opportunitySearchFilter('acme', ['a', 'b'])).toBe('name.ilike."%acme%",customer_id.in.(a,b)')
  })

  it('keeps commas, parentheses and quotes inside the quoted value', () => {
    expect(opportunitySearchFilter('a,(b)"\\', [])).toBe('name.ilike."%a,(b)\\"\\\\%"')
  })
})
