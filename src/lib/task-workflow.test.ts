import { describe, it, expect } from 'vitest'
import { splitStatusRecipients } from './task-workflow'

const task = { created_by: 'boss', assigned_to: 'worker' }

describe('splitStatusRecipients', () => {
  it('asks only the creator to approve', () => {
    expect(splitStatusRecipients('in_progress', 'waiting_on_approval', task, 'worker'))
      .toEqual({ kind: 'approval', targeted: ['boss'], others: [] })
    expect(splitStatusRecipients('in_progress', 'waiting_on_approval', task, 'boss'))
      .toEqual({ kind: 'approval', targeted: [], others: ['worker'] })
  })
  it('tells only the assignee that work was sent back', () => {
    expect(splitStatusRecipients('waiting_on_approval', 'in_progress', task, 'boss'))
      .toEqual({ kind: 'changes', targeted: ['worker'], others: [] })
    expect(splitStatusRecipients('waiting_on_approval', 'in_progress', task, 'worker'))
      .toEqual({ kind: 'changes', targeted: [], others: ['boss'] })
  })
  it('treats other moves as neutral for everyone but the actor', () => {
    expect(splitStatusRecipients('not_started', 'in_progress', task, 'admin'))
      .toEqual({ kind: null, targeted: [], others: ['boss', 'worker'] })
  })
})
