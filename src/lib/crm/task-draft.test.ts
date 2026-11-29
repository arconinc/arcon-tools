import { describe, it, expect } from 'vitest'
import { changedFields, hasUnsentDraft, rebaseForm } from './task-draft'

describe('hasUnsentDraft', () => {
  it('is false for empty or whitespace-only text with no files', () => {
    expect(hasUnsentDraft('', 0)).toBe(false)
    expect(hasUnsentDraft('  \n ', 0)).toBe(false)
  })
  it('is true when there is text', () => {
    expect(hasUnsentDraft('hello', 0)).toBe(true)
  })
  it('is true when only files are attached', () => {
    expect(hasUnsentDraft('', 1)).toBe(true)
  })
})

describe('stale task form', () => {
  const opened = { status: 'in_progress', priority: 'medium' }

  it('sends nothing when the user only replied', () => {
    expect(changedFields(opened, opened)).toEqual({})
  })
  it('sends only the edited field', () => {
    expect(changedFields({ ...opened, priority: 'high' }, opened)).toEqual({ priority: 'high' })
  })
  it('takes changes from others for untouched fields and keeps edits', () => {
    const form = { ...opened, priority: 'high' }
    const fresh = { status: 'waiting_on_approval', priority: 'low' }
    expect(rebaseForm(form, opened, fresh)).toEqual({ status: 'waiting_on_approval', priority: 'high' })
  })
})
