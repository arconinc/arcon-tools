import { describe, expect, it } from 'vitest'
import { filledAccountFields } from './account-fields'

describe('filledAccountFields', () => {
  it('keeps filled values and drops blank, null and unchecked ones', () => {
    expect(filledAccountFields({
      company_type: ' Customer ',
      premier_group_member: true,
      is_mta: false,
      orders_email: '',
      speciality: null,
    })).toEqual([
      { label: 'Company Type', value: 'Customer' },
      { label: 'Premier Group Member', value: 'Yes' },
    ])
  })
})
