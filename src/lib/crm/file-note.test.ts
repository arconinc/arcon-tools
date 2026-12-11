import { describe, it, expect } from 'vitest'
import { parseFileNote, FILE_NOTE_MAX } from './file-note'

describe('parseFileNote', () => {
  it('treats missing, null and blank as null', () => {
    expect(parseFileNote(undefined)).toEqual({ value: null })
    expect(parseFileNote(null)).toEqual({ value: null })
    expect(parseFileNote('   ')).toEqual({ value: null })
  })
  it('trims a normal note', () => {
    expect(parseFileNote('  hi there ')).toEqual({ value: 'hi there' })
  })
  it('rejects non-strings', () => {
    expect(parseFileNote(42)).toEqual({ error: 'note must be a string' })
  })
  it('rejects notes over the max, accepts exactly the max', () => {
    expect(parseFileNote('a'.repeat(FILE_NOTE_MAX))).toEqual({ value: 'a'.repeat(FILE_NOTE_MAX) })
    expect(parseFileNote('a'.repeat(FILE_NOTE_MAX + 1))).toHaveProperty('error')
  })
})
