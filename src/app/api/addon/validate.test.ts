import { describe, it, expect } from 'vitest'
import { parseNewCustomer, parseNewContact, parseNewOpportunity, parseOpportunityValue, ilikeExact, normalizeEmails, isEmail, sameTask } from './validate'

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

describe('email validation', () => {
  it('isEmail accepts addresses and rejects typos', () => {
    expect(isEmail('bob@acme.com')).toBe(true)
    expect(isEmail('bob@acme')).toBe(false)
    expect(isEmail('bob acme.com')).toBe(false)
  })
  it('customer and contact parsers reject a bad email', () => {
    expect(parseNewCustomer({ name: 'Acme', contact: { first_name: 'A', last_name: 'B', email: 'bob@acme' } }).ok).toBe(false)
    expect(parseNewContact({ customer_id: 'c', first_name: 'A', last_name: 'B', email: 'nope' }).ok).toBe(false)
    expect(parseNewContact({ customer_id: 'c', first_name: 'A', last_name: 'B', email: '' }).ok).toBe(true)
  })
})

describe('parseNewCustomer force', () => {
  it('only an explicit true skips the duplicate check', () => {
    const f = (force: unknown) => { const r = parseNewCustomer({ name: 'A', force }); return r.ok && r.value.force }
    expect(f(true)).toBe(true)
    expect(f('true')).toBe(false)
    expect(f(undefined)).toBe(false)
  })
})

describe('sameTask', () => {
  const base = {
    description: 'From: a\nthread 1', customer_id: 'c1', contact_id: null,
    assigned_to: 'u1', priority: 'medium', due_date: '2026-12-16',
  }
  it('matches a repeat of the same save', () => {
    expect(sameTask(base, { ...base, description: ' From: a\nthread 1 ' })).toBe(true)
  })
  it('a reply with the same subject but different text is a new task', () => {
    expect(sameTask(base, { ...base, description: 'From: a\nthread 2' })).toBe(false)
  })
  it('same title for a different customer is a new task', () => {
    expect(sameTask(base, { ...base, customer_id: 'c2' })).toBe(false)
    expect(sameTask({ ...base, description: null }, { ...base, description: '' })).toBe(true)
  })
  it('the same email given to someone else, or with another priority or due date, is a new task', () => {
    expect(sameTask(base, { ...base, assigned_to: 'u2' })).toBe(false)
    expect(sameTask(base, { ...base, priority: 'high' })).toBe(false)
    expect(sameTask(base, { ...base, due_date: '2026-12-20' })).toBe(false)
  })
})
