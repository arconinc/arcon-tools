import { describe, it, expect } from 'vitest'
import { resolveRepFilter, withMissingOptions } from './customer-rep-filter'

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
  it('keeps a chip for a selection that is no longer listed', () => {
    expect(withMissingOptions([{ value: 'a', label: 'A' }], ['a', 'gone', 'team:team_az'])).toEqual([
      { value: 'a', label: 'A' },
      { value: 'gone', label: 'Unavailable rep' },
      { value: 'team:team_az', label: 'Team AZ' },
    ])
  })
})
