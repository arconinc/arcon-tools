import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { verifyAddonIdToken } from './google-id-token'

export interface AddonUser {
  id: string
  email: string
  display_name: string
}

/**
 * Authenticates requests from the Gmail Add-On.
 *
 * Expects:
 *   X-Identity-Token: <Google ID token from ScriptApp.getIdentityToken()>
 *
 * The token is verified with Google (signature, expiry, audience = ADDON_OAUTH_CLIENT_ID),
 * so the caller can only act as the Google account they are actually signed in as.
 * Returns the matching Arc user, or null if auth fails.
 */
export async function requireAddonUser(req: NextRequest): Promise<AddonUser | null> {
  const idToken = req.headers.get('x-identity-token')
  if (!idToken) return null

  const email = await verifyAddonIdToken(idToken)
  if (!email) return null

  const adminClient = createAdminClient()
  const { data: user } = await adminClient
    .from('users')
    .select('id, email, display_name')
    .eq('email', email)
    .is('deactivated_at', null)
    .single()

  if (!user) return null
  return user as AddonUser
}
