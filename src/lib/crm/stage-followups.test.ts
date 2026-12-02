import { describe, it, expect } from 'vitest'
import { stageFollowUp, defaultFollowUpDate } from './stage-followups'

describe('stageFollowUp', () => {
  const ctx = { oppName: 'Spring Hats', customerName: 'Acme', contactName: 'Jo Lee', value: 12000 }

  it('names the opportunity in the title and includes background', () => {
    const f = stageFollowUp('Follow Up on Quote', ctx)!
    expect(f.title).toBe('Follow up on quote for Spring Hats')
    expect(f.description).toContain('Acme')
    expect(f.description).toContain('Jo Lee')
    expect(f.description).toContain('$12,000')
  })

  it('has copy for every pipeline stage and none for unknown ones', () => {
    for (const s of ['Send Quote', 'Follow Up on Quote', 'Quote Accepted', 'Send Thank You Email']) {
      expect(stageFollowUp(s, ctx)).not.toBeNull()
    }
    expect(stageFollowUp('Nope', ctx)).toBeNull()
    expect(stageFollowUp(null, ctx)).toBeNull()
  })

  it('escapes HTML in names', () => {
    expect(stageFollowUp('Send Quote', { oppName: 'x', customerName: '<b>A</b>' })!.description).not.toContain('<b>A')
  })
})

describe('defaultFollowUpDate', () => {
  it('is a week out by default, rolling over month ends', () => {
    expect(defaultFollowUpDate('Follow Up on Quote', new Date(2026, 11, 28))).toBe('2027-01-04')
    expect(defaultFollowUpDate(null, new Date(2026, 11, 2))).toBe('2026-12-09')
  })

  it('is 2 days out for Send Quote', () => {
    expect(defaultFollowUpDate('Send Quote', new Date(2026, 11, 30))).toBe('2027-01-01')
  })
})
