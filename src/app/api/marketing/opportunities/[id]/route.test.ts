import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let current: Record<string, unknown> = {}
const query: any = new Proxy({}, {
  get: (_, method: string) =>
    method === 'then'
      ? (resolve: (v: unknown) => void) => resolve({ data: current, error: null })
      : () => query,
})
const completeTasks = vi.fn(async () => ({ error: null }))

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => query }) }))
vi.mock('@/lib/crm/require-user', () => ({ requireUser: async () => ({ id: 'u1', is_admin: false }) }))
vi.mock('@/lib/crm/complete-opportunity-tasks', () => ({ completeOpenTasksForOpportunity: completeTasks }))
vi.mock('@/lib/crm/tags', () => ({ setEntityTags: vi.fn() }))
vi.mock('@/lib/crm/task-enrich', () => ({ withAssigneeNames: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))

const { PATCH, DELETE } = await import('./route')
const patch = (status: string) =>
  PATCH(
    new NextRequest('http://x/api/marketing/opportunities/o1', { method: 'PATCH', body: JSON.stringify({ status }) }),
    { params: Promise.resolve({ id: 'o1' }) },
  )

describe('PATCH /api/marketing/opportunities/[id] task completion', () => {
  beforeEach(() => { completeTasks.mockClear() })

  it('completes open tasks when status changes to won', async () => {
    current = { status: 'open' }
    await patch('won')
    expect(completeTasks).toHaveBeenCalledWith(expect.anything(), 'o1')
  })

  it('completes open tasks when status changes to lost', async () => {
    current = { status: 'won' }
    await patch('lost')
    expect(completeTasks).toHaveBeenCalledTimes(1)
  })

  it('leaves tasks alone when a save resends the same closed status', async () => {
    current = { status: 'won' }
    await patch('won')
    expect(completeTasks).not.toHaveBeenCalled()
  })

  it('leaves tasks alone when the user declines to complete them', async () => {
    current = { status: 'open' }
    await PATCH(
      new NextRequest('http://x/api/marketing/opportunities/o1', { method: 'PATCH', body: JSON.stringify({ status: 'won', complete_tasks: false }) }),
      { params: Promise.resolve({ id: 'o1' }) },
    )
    expect(completeTasks).not.toHaveBeenCalled()
  })

  it('leaves tasks alone when re-opening', async () => {
    current = { status: 'won' }
    await patch('open')
    expect(completeTasks).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/marketing/opportunities/[id]', () => {
  it('lets a non-admin soft-delete', async () => {
    current = [{ id: 'o1' }] as any
    const res = await DELETE(new NextRequest('http://x/api/marketing/opportunities/o1', { method: 'DELETE' }), { params: Promise.resolve({ id: 'o1' }) })
    expect(res.status).toBe(200)
  })
})
