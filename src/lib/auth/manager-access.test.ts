import { describe, it, expect } from 'vitest'
import { canReviewAsManagerOrHr } from './manager-access'

const base = { isAdmin: false, isHr: false, callerId: 'alex', requesterId: 'jake', requesterManagerId: 'alex' }

describe('canReviewAsManagerOrHr', () => {
  it('lets the direct manager review', () => {
    expect(canReviewAsManagerOrHr(base)).toBe(true)
  })
  it('blocks a non-manager', () => {
    expect(canReviewAsManagerOrHr({ ...base, callerId: 'bob' })).toBe(false)
  })
  it('blocks when requester has no manager', () => {
    expect(canReviewAsManagerOrHr({ ...base, requesterManagerId: null })).toBe(false)
  })
  it('lets HR and admins review anyone (backup for Alex)', () => {
    expect(canReviewAsManagerOrHr({ ...base, callerId: 'hr', isHr: true })).toBe(true)
    expect(canReviewAsManagerOrHr({ ...base, callerId: 'adm', isAdmin: true })).toBe(true)
  })
  it('blocks a manager approving their own request', () => {
    expect(canReviewAsManagerOrHr({ ...base, requesterId: 'alex', requesterManagerId: 'alex' })).toBe(false)
  })
})
