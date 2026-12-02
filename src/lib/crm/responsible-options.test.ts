import { describe, it, expect } from 'vitest'
import { buildResponsibleOptions, responsibleLabel } from './responsible-options'

describe('responsible options', () => {
  it('labels Aaron and Alex with their teams', () => {
    expect(responsibleLabel('Aaron Wheatcraft')).toBe('Aaron Wheatcraft (Dream Team)')
    expect(responsibleLabel('Alex DePallo')).toBe('Alex DiPaolo (Team AZ)')
    expect(responsibleLabel('Jill Begley')).toBe('Jill Begley')
    expect(responsibleLabel(null)).toBeNull()
  })

  it('adds Brooke and Chloe to the roster without duplicates', () => {
    const roster = [{ id: '1', display_name: 'Aaron Wheatcraft' }, { id: '2', display_name: 'Brooke Bowlin' }]
    const all = [...roster, { id: '3', display_name: 'Chloe McKinney' }, { id: '4', display_name: 'Someone Else' }]
    expect(buildResponsibleOptions(roster, all).map((o) => o.label)).toEqual([
      'Aaron Wheatcraft (Dream Team)', 'Brooke Bowlin', 'Chloe McKinney',
    ])
  })
})
