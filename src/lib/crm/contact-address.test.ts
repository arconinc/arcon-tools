import { describe, expect, it } from 'vitest'
import { addressHeading, filledFields } from './contact-address'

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
