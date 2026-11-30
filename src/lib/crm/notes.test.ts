import { describe, expect, it, vi } from 'vitest'

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))

import { fetchNotes } from './notes'

const dbReturning = (result: object) => {
  const query = { select: () => query, eq: () => query, order: async () => result }
  return { from: () => query } as unknown as Parameters<typeof fetchNotes>[0]
}

describe('fetchNotes', () => {
  it('prefers the original author name and falls back to the Arc user', async () => {
    const row = { title: null, body: 'hi', created_at: '2026-01-01' }
    const notes = await fetchNotes(dbReturning({ data: [
      { ...row, id: '1', original_author_name: 'Old Rep', users: { display_name: 'Arc User' } },
      { ...row, id: '2', original_author_name: null, users: { display_name: 'Arc User' } },
      { ...row, id: '3', original_author_name: null, users: null },
    ] }), 'customer_id', 'c')
    expect(notes.map((n) => n.author)).toEqual(['Old Rep', 'Arc User', null])
  })

  it('returns an empty list when the read fails', async () => {
    expect(await fetchNotes(dbReturning({ data: null, error: { message: 'boom' } }), 'contact_id', 'c')).toEqual([])
  })
})
