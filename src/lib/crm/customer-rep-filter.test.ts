import { describe, it, expect } from 'vitest'
import { resolveRepFilter } from './customer-rep-filter'

describe('customer rep filter', () => {
  const teams = { dream_team: ['a', 'b'] }

  it('expands teams and merges with reps without duplicates', () => {
    expect(resolveRepFilter(['b', 'c', 'team:dream_team'], teams)).toEqual(['b', 'c', 'a'])
  })
  it('filters nothing when nothing is selected', () => {
    expect(resolveRepFilter([], teams)).toEqual([])
  })
  it('matches no one, not everyone, for an empty team', () => {
    expect(resolveRepFilter(['team:team_az'], teams)).toEqual(['00000000-0000-0000-0000-000000000000'])
  })
})
