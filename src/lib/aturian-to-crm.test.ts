import { describe, it, expect } from 'vitest'
import { mapAturianCommissionedClient, queueEntryToCreateForm } from './aturian-to-crm'
import type { AturianCustomerQueueEntry } from '@/types'

describe('mapAturianCommissionedClient', () => {
  it('maps known values', () => {
    expect(mapAturianCommissionedClient('Standard')).toBe('Standard')
    expect(mapAturianCommissionedClient('Standard with Split')).toBe('Standard with Split')
    expect(mapAturianCommissionedClient('Non-Credit card store')).toBe('Standard Non Credit Card Store')
    expect(mapAturianCommissionedClient('Credit Card Store')).toBe('Standard')
  })
  it('returns empty for unknown/null', () => {
    expect(mapAturianCommissionedClient(null)).toBe('')
    expect(mapAturianCommissionedClient('nope')).toBe('')
  })
})

describe('queueEntryToCreateForm', () => {
  it('copies known fields and nulls become empty strings', () => {
    const form = queueEntryToCreateForm({
      company_name: 'Acme', assigned_to: 'u1', phone: null, website: 'https://a.com',
      commissioned_client: 'Standard', tax_exempt: true,
      address1: '1 Main', address2: null, city: 'Town', state: 'MN', zip: '55000',
      orderer_first_name: 'A', orderer_last_name: 'B', orderer_email: 'a@b.com',
      ap_first_name: null, ap_last_name: null, ap_email: null,
    } as unknown as AturianCustomerQueueEntry)
    expect(form).toMatchObject({
      name: 'Acme', assigned_to: 'u1', phone: '', website: 'https://a.com', tax_exempt: 'yes',
      billing_address1: '1 Main', billing_address2: '', billing_city: 'Town',
      orderer_email: 'a@b.com', ap_first_name: '', client_status: 'Active',
    })
  })
})
