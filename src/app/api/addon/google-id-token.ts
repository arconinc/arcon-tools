// Verifies the Google OpenID Connect ID token the Gmail Add-On sends (ScriptApp.getIdentityToken()).
// Google's tokeninfo endpoint checks the signature and expiry; we check audience, issuer and email.

export interface TokenInfo {
  aud?: string
  iss?: string
  email?: string
  email_verified?: string | boolean
  exp?: string | number
}

/** Pure check of a tokeninfo payload. Returns the verified lowercase email, or null. */
export function emailFromTokenInfo(info: TokenInfo, expectedAud: string, nowSec = Date.now() / 1000): string | null {
  if (!expectedAud || info.aud !== expectedAud) return null
  if (info.iss !== 'accounts.google.com' && info.iss !== 'https://accounts.google.com') return null
  if (String(info.email_verified) !== 'true') return null
  if (!info.email || Number(info.exp) <= nowSec) return null
  return info.email.toLowerCase()
}

// ponytail: per-instance cache keyed by token; avoids a tokeninfo round trip on every add-on call
const cache = new Map<string, { email: string; exp: number }>()

export async function verifyAddonIdToken(token: string): Promise<string | null> {
  const expectedAud = process.env.ADDON_OAUTH_CLIENT_ID
  if (!expectedAud) return null // fail closed when unconfigured

  const now = Date.now() / 1000
  const hit = cache.get(token)
  if (hit && hit.exp > now) return hit.email

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`, { cache: 'no-store' })
  if (!res.ok) return null
  const info = (await res.json()) as TokenInfo
  const email = emailFromTokenInfo(info, expectedAud, now)
  if (email) {
    if (cache.size > 500) cache.clear()
    cache.set(token, { email, exp: Number(info.exp) })
  }
  return email
}
