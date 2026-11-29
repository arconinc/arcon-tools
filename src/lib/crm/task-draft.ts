/** True when the message composer holds something the user hasn't sent yet. */
export function hasUnsentDraft(text: string, fileCount: number): boolean {
  return text.trim().length > 0 || fileCount > 0
}

// An open task form is a snapshot. These two keep it from writing that snapshot
// back over changes other people made in the meantime.

/** Fields the user actually changed, i.e. the only ones a save should send. */
export function changedFields<T extends object>(form: T, baseline: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(form).filter(([key, value]) => value !== baseline[key as keyof T]),
  ) as Partial<T>
}

/** Moves untouched form fields to the latest saved values; edited ones are kept. */
export function rebaseForm<T extends object>(form: T, baseline: T, fresh: T): T {
  return { ...fresh, ...changedFields(form, baseline) }
}
