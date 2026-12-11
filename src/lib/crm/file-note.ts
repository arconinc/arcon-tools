export const FILE_NOTE_MAX = 2000

/** Validates an optional file note. Returns the trimmed value (null when empty) or an error message. */
export function parseFileNote(note: unknown): { value: string | null } | { error: string } {
  if (note == null) return { value: null }
  if (typeof note !== 'string') return { error: 'note must be a string' }
  const trimmed = note.trim()
  if (trimmed.length > FILE_NOTE_MAX) return { error: `note must be ${FILE_NOTE_MAX} characters or fewer` }
  return { value: trimmed || null }
}
