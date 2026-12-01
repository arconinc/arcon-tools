import { encrypt, decrypt, type EncryptedData } from '@/lib/encryption'

const PLAIN = ['name', 'website', 'account_number', 'notes'] as const
const SECRET = ['username', 'password'] as const

// Request body -> table columns. Only keys present in the body are written.
// Returns null when the name is blank (or missing on create) or a value is not text.
export function toRow(body: unknown, creating: boolean): Record<string, unknown> | null {
  if (!body || typeof body !== 'object') return null
  const input = body as Record<string, unknown>
  const row: Record<string, unknown> = {}

  for (const key of [...PLAIN, ...SECRET]) {
    if (!(key in input)) continue
    const raw = input[key] ?? ''
    if (typeof raw !== 'string') return null
    // Passwords keep their spaces exactly as typed.
    const value = key === 'password' ? raw : raw.trim()
    if (key === 'username' || key === 'password') row[`${key}_enc`] = value ? encrypt(value) : null
    else row[key] = value || null
  }

  if ((creating || 'name' in row) && !row.name) return null
  return row
}

export const reveal = (value: EncryptedData | null) => (value ? decrypt(value) : '')
