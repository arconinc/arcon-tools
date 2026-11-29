// Pure merge helpers for background task polling. Polls only touch what others
// can change: the thread and saved task fields on an open task (the form keeps
// the user's own edits, see rebaseForm), and the list rows on the board.

const SHARED_FIELDS = [
  'title', 'status', 'assigned_to', 'team_id', 'priority', 'due_date', 'progress',
  // Resolved objects behind the ids above, used for names and People involved.
  'assigned_user', 'team', 'last_worked_user', 'delegator_users',
] as const

type Threaded = {
  comments?: { id: string }[]
  history?: unknown[]
  attachments?: unknown[]
}

export function mergePolledThread<T extends Threaded>(
  current: T,
  fresh: T,
): { task: T; newCommentIds: string[] } {
  const known = new Set((current.comments ?? []).map((c) => c.id))
  const newCommentIds = (fresh.comments ?? []).filter((c) => !known.has(c.id)).map((c) => c.id)
  const next = { ...current } as Record<string, unknown>
  let same = true
  for (const key of ['comments', 'history', 'attachments', ...SHARED_FIELDS]) {
    const value = (fresh as Record<string, unknown>)[key]
    if (JSON.stringify(next[key]) === JSON.stringify(value)) continue
    next[key] = value
    same = false
  }
  return { task: same ? current : (next as T), newCommentIds }
}

// Returns `prev` untouched when nothing changed, so React skips the re-render.
// The task open in the modal is being read live, so its unread badge stays 0.
export function mergePolledList<T extends { id: string; unread_comment_count?: number }>(
  prev: T[],
  fresh: T[],
  openTaskId: string | null,
): T[] {
  const next = openTaskId
    ? fresh.map((t) => (t.id === openTaskId ? { ...t, unread_comment_count: 0 } : t))
    : fresh
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
}
