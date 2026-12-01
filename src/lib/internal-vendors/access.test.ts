import { beforeEach, describe, expect, it, vi } from 'vitest'

const state: { authUser: unknown; dbUser: unknown; row: unknown } = { authUser: null, dbUser: null, row: null }

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.authUser } }) } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: table === 'users' ? state.dbUser : state.row }) }),
      }),
    }),
  }),
}))

import { getVendorAccess } from './access'

describe('getVendorAccess', () => {
  beforeEach(() => {
    state.authUser = { id: 'g1' }
    state.dbUser = { id: 'u1', is_admin: true, deactivated_at: null }
    state.row = { can_manage: false }
  })

  it('allows a listed user', async () => {
    expect(await getVendorAccess()).toEqual({ userId: 'u1', canManage: false })
  })

  it('blocks an admin who is not listed', async () => {
    state.row = null
    expect(await getVendorAccess()).toBeNull()
  })

  it('blocks signed-out and deactivated users', async () => {
    state.dbUser = { id: 'u1', deactivated_at: '2026-01-01' }
    expect(await getVendorAccess()).toBeNull()
    state.authUser = null
    expect(await getVendorAccess()).toBeNull()
  })
})
