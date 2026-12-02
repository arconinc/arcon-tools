import { beforeEach, describe, expect, it, vi } from 'vitest'

const state: { authUser: unknown; dbUser: unknown; row: unknown; grants: { vendor_id: string }[] } =
  { authUser: null, dbUser: null, row: null, grants: [] }

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.authUser } }) } }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table === 'users' ? state.dbUser : state.row }),
          then: (resolve: (v: unknown) => void) => resolve({ data: state.grants }),
        }),
      }),
    }),
  }),
}))

import { canViewVendor, getVendorAccess, requireSuperAdmin } from './access'

describe('getVendorAccess', () => {
  beforeEach(() => {
    state.authUser = { id: 'g1' }
    state.dbUser = { id: 'u1', is_admin: true, deactivated_at: null }
    state.row = null
    state.grants = []
  })

  it('treats a can_manage row as super admin', async () => {
    state.row = { can_manage: true }
    const access = (await getVendorAccess())!
    expect(access.superAdmin).toBe(true)
    expect(canViewVendor(access, 'any')).toBe(true)
    expect(await requireSuperAdmin()).not.toBeNull()
  })

  it('lets someone see only the vendors shared with them', async () => {
    state.grants = [{ vendor_id: 'v1' }]
    const access = (await getVendorAccess())!
    expect(access.superAdmin).toBe(false)
    expect(canViewVendor(access, 'v1')).toBe(true)
    expect(canViewVendor(access, 'v2')).toBe(false)
    expect(await requireSuperAdmin()).toBeNull()
  })

  it('blocks an admin with no row and no shared vendor', async () => {
    expect(await getVendorAccess()).toBeNull()
  })

  it('blocks signed-out and deactivated users', async () => {
    state.row = { can_manage: true }
    state.dbUser = { id: 'u1', deactivated_at: '2026-01-01' }
    expect(await getVendorAccess()).toBeNull()
    state.authUser = null
    expect(await getVendorAccess()).toBeNull()
  })
})
