import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'

const calls: unknown[][] = []
const query: any = new Proxy({}, {
  get: (_, method: string) =>
    method === 'then'
      ? (resolve: (v: unknown) => void) => resolve({ data: [], count: 0, error: null })
      : (...args: unknown[]) => { calls.push([method, ...args]); return query },
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => query }) }))
vi.mock('@/lib/crm/require-user', () => ({ requireUser: async () => ({ id: 'u1', is_admin: false }) }))

const { GET } = await import('./route')

describe('GET /api/marketing/opportunities', () => {
  it('filters responsible user separately from owner', async () => {
    await GET(new NextRequest('http://x/api/marketing/opportunities?responsible=a,b'))
    expect(calls).toContainEqual(['in', 'responsible_user_id', ['a', 'b']])
    expect(calls.some((c) => c[0] === 'in' && c[1] === 'assigned_to')).toBe(false)
  })

  it('sorts by customer name ascending unless told otherwise', async () => {
    calls.length = 0
    await GET(new NextRequest('http://x/api/marketing/opportunities'))
    expect(calls).toContainEqual(['order', 'crm_customers(name)', { ascending: true, nullsFirst: false }])
    calls.length = 0
    await GET(new NextRequest('http://x/api/marketing/opportunities?sort=value&dir=desc'))
    expect(calls).toContainEqual(['order', 'value', { ascending: false, nullsFirst: false }])
  })
})
