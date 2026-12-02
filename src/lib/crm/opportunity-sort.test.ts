import { describe, it, expect } from 'vitest'
import { parseOpportunitySort } from './opportunity-sort'

describe('parseOpportunitySort', () => {
  it('defaults to customer ascending', () => {
    expect(parseOpportunitySort(null, null)).toEqual({ key: 'customer', dir: 'asc' })
    expect(parseOpportunitySort('bogus', 'desc')).toEqual({ key: 'customer', dir: 'asc' })
  })
  it('accepts a known key and direction', () => {
    expect(parseOpportunitySort('value', 'desc')).toEqual({ key: 'value', dir: 'desc' })
  })
})
