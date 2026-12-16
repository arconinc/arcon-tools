import { describe, expect, it } from 'vitest'
import { addressHeading, filledFields, hasAnyAddress } from './contact-address'

describe('addressHeading', () => {
  it('uses the chosen type, else the fallback', () => {
    expect(addressHeading('home', 'Mailing Address')).toBe('Home Address')
    expect(addressHeading('office', 'Other Address')).toBe('Office Location')
    expect(addressHeading(null, 'Mailing Address')).toBe('Mailing Address')
    expect(addressHeading(undefined, 'Other Address')).toBe('Other Address')
  })
})

describe('filledFields', () => {
  it('drops blank values and trims the rest', () => {
    expect(filledFields({ mailing_city: ' Lakeville ', mailing_zip: '  ', other_city: '' }))
      .toEqual({ mailing_city: 'Lakeville' })
  })
})

describe('hasAnyAddress', () => {
  it('counts any single field in either slot', () => {
    expect(hasAnyAddress({ mailing_zip: '55044' })).toBe(true)
    expect(hasAnyAddress({ other_address_type: 'home' })).toBe(true)
    expect(hasAnyAddress({ mailing_city: null, other_city: '' })).toBe(false)
  })
})
