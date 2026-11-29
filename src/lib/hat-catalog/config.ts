// Settings for requests to Richardson's image portal. These are constants on
// purpose: we stay slow and polite, so nobody can turn the limits up from an env var.

/** Hosts we may fetch. No user-supplied URL ever reaches fetch. */
export const ALLOWED_HOSTS = new Set(['richardsonsports.canto.com'])

export const USER_AGENT = 'ArconTheArc/1.0 (+https://thearc.arconinc.com)'

export const MIN_DELAY_MS = 5_000
export const JITTER_MS = 2_000
export const MAX_DELAY_MS = 60_000
export const REQUEST_TIMEOUT_MS = 15_000

export const BLANKS_BUCKET = 'hat-blanks'

export function isAllowedUrl(raw: string): boolean {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  return u.protocol === 'https:' && ALLOWED_HOSTS.has(u.host)
}
