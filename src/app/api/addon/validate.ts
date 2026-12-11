// Request-body validation for the Gmail add-on create routes. Required fields match The Arc's own forms:
// customer = name; contact = first + last name; opportunity = name + customer.

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

export interface NewContactInput { first_name: string; last_name: string; email: string | null }

/** A contact needs both names; returns null when either is blank. */
export function parseContactFields(raw: any): NewContactInput | null {
  const first_name = str(raw?.first_name)
  const last_name = str(raw?.last_name)
  if (!first_name || !last_name) return null
  return { first_name, last_name, email: str(raw?.email) || null }
}

export function parseNewCustomer(body: any): Parsed<{ name: string; assigned_to: string | null; contact: NewContactInput | null; force: boolean }> {
  const name = str(body?.name)
  if (!name) return { ok: false, error: 'Company name is required' }
  const contactEmail = str(body?.contact?.email)
  if (contactEmail && !isEmail(contactEmail)) return { ok: false, error: 'Contact email is not a valid address' }
  return { ok: true, value: { name, assigned_to: str(body?.assigned_to) || null, contact: parseContactFields(body?.contact), force: body?.force === true } }
}

export function parseNewContact(body: any): Parsed<NewContactInput & { customer_id: string }> {
  const customer_id = str(body?.customer_id)
  if (!customer_id) return { ok: false, error: 'Customer is required' }
  const contact = parseContactFields(body)
  if (!contact) return { ok: false, error: 'First name and last name are required' }
  if (contact.email && !isEmail(contact.email)) return { ok: false, error: 'Email is not a valid address' }
  return { ok: true, value: { customer_id, ...contact } }
}

/** Blank is fine (null). Anything else must be a finite, non-negative number. */
export function parseOpportunityValue(v: unknown): Parsed<number | null> {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return { ok: true, value: null }
  const n = Number(typeof v === 'string' ? v.replace(/[$,\s]/g, '') : v)
  if (!Number.isFinite(n) || n < 0 || n > 1e12) return { ok: false, error: 'Value must be a number' }
  return { ok: true, value: n }
}

export function parseNewOpportunity(body: any): Parsed<{
  name: string; customer_id: string; contact_id: string | null; responsible_user_id: string | null
  category: string | null; value: number | null; description: string | null
}> {
  const name = str(body?.name)
  if (!name) return { ok: false, error: 'Name is required' }
  const customer_id = str(body?.customer_id)
  if (!customer_id) return { ok: false, error: 'Customer is required' }
  const value = parseOpportunityValue(body?.value)
  if (!value.ok) return value
  return {
    ok: true,
    value: {
      name,
      customer_id,
      contact_id: str(body?.contact_id) || null,
      responsible_user_id: str(body?.responsible_user_id) || null,
      category: str(body?.category) || null,
      value: value.value,
      description: str(body?.description) || null,
    },
  }
}

/** Escape ILIKE metacharacters so a name is matched literally (case-insensitive). */
export const ilikeExact = (s: string) => s.replace(/[\\%_]/g, '\\$&')

/** Lowercased, de-duplicated, valid-looking addresses from a request body list (max 10). */
export function normalizeEmails(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const out = new Set<string>()
  for (const x of list) {
    const e = typeof x === 'string' ? x.trim().toLowerCase() : ''
    if (isEmail(e)) out.add(e)
    if (out.size >= 10) break
  }
  return [...out]
}

export interface TaskIdentity {
  description: string | null; customer_id: string | null; contact_id: string | null
  assigned_to: string | null; priority: string | null; due_date: string | null
}

/** True when two task requests are the same save repeated (same text, links, assignee, priority and due date), not just the same title. */
export function sameTask(a: TaskIdentity, b: TaskIdentity): boolean {
  const d = (x: string | null) => (x ?? '').trim()
  const n = (x: string | null) => x ?? null
  return d(a.description) === d(b.description) && n(a.customer_id) === n(b.customer_id) && n(a.contact_id) === n(b.contact_id) &&
    n(a.assigned_to) === n(b.assigned_to) && n(a.priority) === n(b.priority) && n(a.due_date) === n(b.due_date)
}
