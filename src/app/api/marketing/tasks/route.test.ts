import { describe, it, expect, vi, beforeEach } from 'vitest'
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
vi.mock('@/lib/crm/tasks-service', () => ({ createTask: vi.fn() }))

const { GET } = await import('./route')
const hidesOldCompleted = () => calls.some((c) => c[0] === 'or' && String(c[1]).startsWith('status.neq.completed'))

describe('GET /api/marketing/tasks', () => {
  beforeEach(() => { calls.length = 0 })

  it('filters by contact and keeps its full completed history', async () => {
    await GET(new NextRequest('http://x/api/marketing/tasks?contact_id=c1'))
    expect(calls).toContainEqual(['eq', 'contact_id', 'c1'])
    expect(hidesOldCompleted()).toBe(false)
  })

  it('still hides old completed tasks on the general board', async () => {
    await GET(new NextRequest('http://x/api/marketing/tasks'))
    expect(hidesOldCompleted()).toBe(true)
  })
})
