import { describe, expect, it } from 'vitest'
import { buildGmailSearchQuery, buildGmailSearchUrl, collectEmailAddresses } from './gmail-search'

describe('Gmail search helpers', () => {
  it('normalizes, extracts, and deduplicates contact email addresses', () => {
    expect(collectEmailAddresses([
      ' Jane@Customer.com ',
      'jane@customer.com; sales+orders@customer.co.uk',
      null,
    ])).toEqual(['jane@customer.com', 'sales+orders@customer.co.uk'])
  })

  it('searches sent, received, cc, and bcc mail for every contact', () => {
    expect(buildGmailSearchQuery(['jane@customer.com', 'sam@customer.com'])).toBe(
      '{from:jane@customer.com to:jane@customer.com cc:jane@customer.com bcc:jane@customer.com from:sam@customer.com to:sam@customer.com cc:sam@customer.com bcc:sam@customer.com}'
    )
  })

  it('returns no search when the record has no valid email address', () => {
    expect(buildGmailSearchQuery([null, '', 'not an email'])).toBeNull()
    expect(buildGmailSearchUrl([null])).toBeNull()
  })

  it('encodes the Gmail search into a new-tab-safe URL', () => {
    const query = '{from:jane@customer.com to:jane@customer.com cc:jane@customer.com bcc:jane@customer.com}'
    expect(buildGmailSearchUrl(['jane@customer.com'])).toBe(
      `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`
    )
  })
})
