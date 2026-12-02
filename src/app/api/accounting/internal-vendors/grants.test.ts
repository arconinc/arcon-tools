import { describe, expect, it, vi } from 'vitest'

const hoisted = vi.hoisted(() => ({ access: null as unknown }))

vi.mock('@/lib/internal-vendors/access', () => ({
  requireSuperAdmin: async () => hoisted.access,
  getVendorAccess: async () => hoisted.access,
  canViewVendor: () => false,
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('should not be reached') } }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))

import { DELETE, GET, POST } from './[id]/grants/route'
import { DELETE as deleteVendor, PATCH } from './[id]/route'
import { POST as createVendor } from './route'

const ctx = { params: Promise.resolve({ id: 'v1' }) }
const req = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) })

describe('only super admins can change vendors or sharing', () => {
  it('rejects everyone who is not a super admin', async () => {
    hoisted.access = null // requireSuperAdmin returns null for anyone who is not Amy or Aaron
    for (const res of [
      await GET(req({}), ctx), await POST(req({ user_id: 'u3' }), ctx), await DELETE(req({ user_id: 'u3' }), ctx),
      await PATCH(req({ name: 'x' }), ctx), await deleteVendor(req({}), ctx), await createVendor(req({ name: 'x' })),
    ]) expect(res.status).toBe(403)
  })
})
