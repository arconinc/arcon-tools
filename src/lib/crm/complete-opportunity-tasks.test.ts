import { describe, it, expect } from 'vitest'
import { completeOpenTasksForOpportunity } from './complete-opportunity-tasks'

describe('completeOpenTasksForOpportunity', () => {
  it('completes only the open tasks linked to the opportunity', async () => {
    const calls: unknown[][] = []
    const q: any = new Proxy({}, {
      get: (_, m: string) =>
        m === 'then'
          ? (resolve: (v: unknown) => void) => resolve({ error: null })
          : (...a: unknown[]) => { calls.push([m, ...a]); return q },
    })
    await completeOpenTasksForOpportunity({ from: (t: string) => { calls.push(['from', t]); return q } } as any, 'opp1')
    expect(calls[0]).toEqual(['from', 'crm_tasks'])
    expect(calls[1][1]).toMatchObject({ status: 'completed', progress: 100 })
    expect(calls).toContainEqual(['eq', 'opportunity_id', 'opp1'])
    expect(calls).toContainEqual(['neq', 'status', 'completed'])
  })
})
