import { describe, it, expect } from 'vitest'
import { mergePolledThread, mergePolledList } from './task-poll'

describe('mergePolledThread', () => {
  it('takes thread and saved fields, leaves the rest, reports new comments', () => {
    const current = { description: 'mine', status: 'in_progress', comments: [{ id: 'a' }], history: [], attachments: [] }
    const fresh = { description: 'server', status: 'waiting_on_approval', comments: [{ id: 'a' }, { id: 'b' }], history: [], attachments: [] }
    const { task, newCommentIds } = mergePolledThread(current, fresh)
    expect(task.description).toBe('mine')
    expect(task.status).toBe('waiting_on_approval')
    expect(task.comments).toHaveLength(2)
    expect(newCommentIds).toEqual(['b'])
  })
  it('takes the new people after a reassignment', () => {
    const current = { assigned_user: { id: 'a' }, delegator_users: [] as { id: string }[] }
    const fresh = { assigned_user: { id: 'b' }, delegator_users: [{ id: 'a' }] }
    expect(mergePolledThread(current, fresh).task).toEqual(fresh)
  })
  it('returns same reference when nothing changed', () => {
    const current = { comments: [{ id: 'a' }], history: [], attachments: [] }
    const { task, newCommentIds } = mergePolledThread(current, structuredClone(current))
    expect(task).toBe(current)
    expect(newCommentIds).toEqual([])
  })
})

describe('mergePolledList', () => {
  it('returns prev when unchanged', () => {
    const prev = [{ id: '1', unread_comment_count: 0 }]
    expect(mergePolledList(prev, [{ id: '1', unread_comment_count: 0 }], null)).toBe(prev)
  })
  it('zeroes unread for the open task only', () => {
    const out = mergePolledList([], [{ id: '1', unread_comment_count: 2 }, { id: '2', unread_comment_count: 3 }], '1')
    expect(out.map((t) => t.unread_comment_count)).toEqual([0, 3])
  })
})
