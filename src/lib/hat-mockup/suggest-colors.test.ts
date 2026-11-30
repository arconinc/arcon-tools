import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))

import { suggestColors } from './service'

describe('suggestColors', () => {
  it('keeps colors with an image when the list is cut short', async () => {
    const data = [
      { id: 'a', name: 'No image', hex: '#000000', front_image_path: null },
      { id: 'b', name: 'Has image', hex: '#ffffff', front_image_path: 'x.jpg' },
    ]
    const query = { select: () => query, eq: () => query, neq: async () => ({ data }) }
    const db = { from: () => query } as unknown as Parameters<typeof suggestColors>[0]

    const { total, suggestions } = await suggestColors(db, 'style', null, 1)

    expect(total).toBe(2)
    expect(suggestions.map((c) => c.id)).toEqual(['b'])
  })
})
