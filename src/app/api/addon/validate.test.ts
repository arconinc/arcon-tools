import { describe, it, expect } from 'vitest'
import { parseNewCustomer, parseNewContact, parseNewOpportunity, parseOpportunityValue, ilikeExact, normalizeEmails } from './validate'

describe('parseNewCustomer', () => {
  it('requires a company name', () => {
    expect(parseNewCustomer({ name: '  ' }).ok).toBe(false)
    expect(parseNewCustomer({}).ok).toBe(false)
  })
  it('adds the contact only when both names are present', () => {
    const both = parseNewCustomer({ name: 'Acme', contact: { first_name: 'Bob', last_name: 'Lee', email: ' b@acme.com ' } })
    expect(both.ok && both.value.contact).toEqual({ first_name: 'Bob', last_name: 'Lee', email: 'b@acme.com' })
    const one = parseNewCustomer({ name: 'Acme', contact: { first_name: 'Bob', last_name: '' } })
    expect(one.ok && one.value.contact).toBeNull()
  })
})

describe('parseNewContact', () => {
  it('needs a customer and both names', () => {
    expect(parseNewContact({ first_name: 'A', last_name: 'B' }).ok).toBe(false)
    expect(parseNewContact({ customer_id: 'c', first_name: 'A' }).ok).toBe(false)
    expect(parseNewContact({ customer_id: 'c', first_name: 'A', last_name: 'B' }).ok).toBe(true)
  })
})

describe('parseOpportunityValue', () => {
  it('accepts blank, plain and formatted numbers', () => {
    expect(parseOpportunityValue('')).toEqual({ ok: true, value: null })
    expect(parseOpportunityValue('$1,250.50')).toEqual({ ok: true, value: 1250.5 })
    expect(parseOpportunityValue(0)).toEqual({ ok: true, value: 0 })
  })
  it('rejects junk, negatives and absurd values', () => {
    expect(parseOpportunityValue('abc').ok).toBe(false)
    expect(parseOpportunityValue('-5').ok).toBe(false)
    expect(parseOpportunityValue('1e30').ok).toBe(false)
  })
})

describe('parseNewOpportunity', () => {
  it('requires name and customer', () => {
    expect(parseNewOpportunity({ customer_id: 'c' }).ok).toBe(false)
    expect(parseNewOpportunity({ name: 'Deal' }).ok).toBe(false)
  })
  it('blanks become null', () => {
    const r = parseNewOpportunity({ name: ' Deal ', customer_id: 'c', contact_id: '', category: '', value: '' })
    expect(r.ok && r.value).toMatchObject({ name: 'Deal', contact_id: null, category: null, value: null })
  })
})

describe('ilikeExact', () => {
  it('escapes wildcards', () => expect(ilikeExact('50%_off\\')).toBe('50\\%\\_off\\\\'))
})

describe('normalizeEmails', () => {
  it('lowercases, dedupes, drops junk, caps at 10', () => {
    expect(normalizeEmails([' A@x.com', 'a@x.com', 'nope', 5, 'b@y.org'])).toEqual(['a@x.com', 'b@y.org'])
    expect(normalizeEmails(Array.from({ length: 20 }, (_, i) => `u${i}@x.com`))).toHaveLength(10)
    expect(normalizeEmails('a@x.com')).toEqual([])
  })
})
