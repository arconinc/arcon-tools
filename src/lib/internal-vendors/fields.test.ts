import { beforeAll, describe, expect, it } from 'vitest'
import { reveal, toRow } from './fields'
import type { EncryptedData } from '@/lib/encryption'

beforeAll(() => { process.env.CREDENTIALS_ENCRYPTION_KEY = 'a'.repeat(64) })

describe('internal vendor fields', () => {
  it('encrypts the login and keeps password spaces', () => {
    const row = toRow({ name: ' Comcast ', username: ' amy ', password: ' p w ' }, true)!
    expect(row.name).toBe('Comcast')
    expect(JSON.stringify(row)).not.toContain('p w')
    expect(reveal(row.username_enc as EncryptedData)).toBe('amy')
    expect(reveal(row.password_enc as EncryptedData)).toBe(' p w ')
  })

  it('only writes keys that were sent', () => {
    expect(toRow({ notes: 'x' }, false)).toEqual({ notes: 'x' })
    expect(toRow({ password: '' }, false)).toEqual({ password_enc: null })
  })

  it('rejects a blank name and non-text values', () => {
    expect(toRow({}, true)).toBeNull()
    expect(toRow({ name: '  ' }, false)).toBeNull()
    expect(toRow({ name: 'a', password: 5 }, true)).toBeNull()
  })
})
