import { describe, it, expect } from 'vitest'
import { emailFromTokenInfo } from './google-id-token'

const good = { aud: 'client-1', iss: 'https://accounts.google.com', email: 'Jo@Arconinc.com', email_verified: 'true', exp: '2000' }

describe('emailFromTokenInfo', () => {
  it('accepts a valid token and lowercases email', () => {
    expect(emailFromTokenInfo(good, 'client-1', 1000)).toBe('jo@arconinc.com')
  })
  it('rejects wrong audience, issuer, unverified email, expiry, or unset audience', () => {
    expect(emailFromTokenInfo(good, 'other', 1000)).toBeNull()
    expect(emailFromTokenInfo({ ...good, iss: 'evil.com' }, 'client-1', 1000)).toBeNull()
    expect(emailFromTokenInfo({ ...good, email_verified: 'false' }, 'client-1', 1000)).toBeNull()
    expect(emailFromTokenInfo(good, 'client-1', 3000)).toBeNull()
    expect(emailFromTokenInfo({ ...good, aud: undefined }, '', 1000)).toBeNull()
  })
})
