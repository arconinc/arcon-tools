import { describe, expect, it, vi } from 'vitest'

const deleted: string[] = []

// Just enough of the query builder for duplicateConcept: every insert works except decorations.
function from(table: string) {
  let op = 'select'
  const result = () => {
    if (op === 'insert' && table === 'hat_concept_decorations') return { data: null, error: { message: 'boom' } }
    if (table === 'hat_concept_decorations') return { data: [{ location: 'front', method: 'embroidery' }], error: null }
    return { data: { id: `${table}-id`, current_version: 1, title: 'T', customer_id: 'c' }, error: null }
  }
  const query: Record<string, unknown> = {
    insert: () => { op = 'insert'; return query },
    delete: () => { deleted.push(table); return query },
    then: (resolve: (value: unknown) => void) => resolve(result()),
  }
  for (const name of ['select', 'eq', 'order', 'single', 'maybeSingle']) query[name] = () => query
  return query
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }))
vi.mock('@/lib/cloudinary', () => ({ cloudinary: {} }))
vi.mock('@/lib/hat-mockup/service', () => ({ renderMockup: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))

describe('duplicateConcept', () => {
  it('removes the half-made copy when saving decorations fails', async () => {
    const { duplicateConcept } = await import('./server')
    await expect(duplicateConcept('id', 'user')).rejects.toThrow('boom')
    expect(deleted).toEqual(['hat_concepts'])
  })
})
