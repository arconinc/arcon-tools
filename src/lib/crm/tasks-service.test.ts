import { describe, it, expect, vi, beforeEach } from 'vitest'

let inserted: Record<string, unknown> = {}
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const q: any = {
        select: () => q,
        eq: () => q,
        insert: (row: Record<string, unknown>) => { inserted = row; return q },
        single: async () => ({ data: table === 'crm_contacts' ? { customer_id: 'company' } : { id: 't1' }, error: null }),
      }
      return q
    },
  }),
}))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/notifications/dispatch', () => ({ dispatchNotification: vi.fn(), fetchActor: vi.fn() }))

const { createTask } = await import('./tasks-service')
const actor = { id: 'u1', is_admin: false }

describe('createTask company link', () => {
  beforeEach(() => { inserted = {} })

  it("links the contact's company when none is given", async () => {
    await createTask(actor, { title: 'x', contact_id: 'c1', customer_id: null })
    expect(inserted.customer_id).toBe('company')
  })

  it('keeps a chosen company', async () => {
    await createTask(actor, { title: 'x', contact_id: 'c1', customer_id: 'other' })
    expect(inserted.customer_id).toBe('other')
  })
})
