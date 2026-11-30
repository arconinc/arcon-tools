import { describe, expect, it, vi } from 'vitest'

const updates: { table: string; values: Record<string, unknown>; ids: unknown }[] = []

// Just enough of the query builder to record which rows each update targets.
function from(table: string) {
  let values: Record<string, unknown> | null = null
  const query: Record<string, unknown> = {
    update: (v: Record<string, unknown>) => { values = v; return query },
    upsert: () => query,
    in: (_column: string, ids: unknown) => { if (values) updates.push({ table, values, ids }); return query },
    then: (resolve: (value: unknown) => void) =>
      resolve({ data: [{ id: 'kept', style_number: '900' }, { id: 'dropped', style_number: '901' }], error: null }),
  }
  for (const name of ['select', 'eq', 'or']) query[name] = () => query
  return query
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }))
vi.mock('@/lib/hat-mockup/admin-guard', () => ({ requireAdmin: async () => ({ user: { id: 'admin', is_admin: true } }) }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/hat-catalog/upload', () => ({
  readUpload: async () => [
    ['Style', 'SKU', 'Description', 'UPC', 'Oregon DC', 'Next Avail', 'Texas DC', 'Next Avail'],
    ['900', 'a', '900 Solid Navy OSFM', '', '60', 'N/A', '0', 'N/A'],
  ],
}))

describe('stock upload', () => {
  it('retires the colors of a style that dropped out of the file', async () => {
    const { POST } = await import('./route')
    const res = await POST(new Request('http://localhost/x', { method: 'POST' }))
    expect(res.status).toBe(200)
    expect(updates).toContainEqual({ table: 'hat_colors', values: { is_active: false }, ids: ['kept', 'dropped'] })
    expect(updates.find((u) => u.values.inventory_status === 'unverified')?.ids).toEqual(['dropped'])
  })
})
