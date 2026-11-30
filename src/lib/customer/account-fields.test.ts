import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { filledAccountFields, PRODUCT_LINES, SPECIALITIES } from './account-fields'

describe('filledAccountFields', () => {
  it('keeps filled values and drops blank, null and unchecked ones', () => {
    expect(filledAccountFields({
      company_type: ' Customer ',
      premier_group_member: true,
      is_mta: false,
      orders_email: '',
      speciality: null,
      arcon_password: ' pw ',
    })).toEqual([
      { label: 'Company Type', value: 'Customer', copy: false },
      { label: 'Arcon Password', value: ' pw ', copy: true },
      { label: 'Premier Group Member', value: 'Yes', copy: false },
    ])
  })
})

describe('account field dropdowns', () => {
  it('only offers values the database accepts', () => {
    const sql = readFileSync('supabase/migrations/20261111120000_insightly_customer_fields.sql', 'utf8')
    for (const [column, options] of [['product_line', PRODUCT_LINES], ['speciality', SPECIALITIES]] as const) {
      const list = sql.split(`${column} is null or ${column} in (`)[1].split(')\n')[0]
      expect(options).toEqual([...list.matchAll(/'([^']*)'/g)].map((m) => m[1]))
    }
  })
})
