'use client'

import { useEffect, useRef, useState } from 'react'
import { TaskFormModal, type TaskFormTask } from '@/components/crm/CreateTaskModal'
import { mergePolledThread } from '@/lib/crm/task-poll'

const POLL_MS = 10_000

export function TaskDetailModal({
  taskId,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
  onOpened,
}: {
  taskId: string | null
  onClose: () => void
  // Fires once the task is open — opening is what marks its comments read.
  onOpened?: (taskId: string) => void
  onTaskUpdated?: (task: TaskFormTask) => void
  onTaskDeleted?: () => void
}) {
  const [task, setTask] = useState<TaskFormTask | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newCommentIds, setNewCommentIds] = useState<Set<string>>(new Set())
  const taskRef = useRef<TaskFormTask | null>(null)
  taskRef.current = task

  // While open, pull in the thread (messages, history, attachments) from
  // others. Only those fields are merged, so form edits and the composer
  // draft are never touched. New messages get highlighted and marked read.
  useEffect(() => {
    if (!taskId) return
    const id = setInterval(async () => {
      const before = taskRef.current
      if (document.hidden || !before || before.id !== taskId) return
      try {
        const res = await fetch(`/api/marketing/tasks/${taskId}`)
        if (!res.ok) return
        const fresh = await res.json()
        // Skip if the task changed locally (reply/save) while this was in flight.
        if (taskRef.current !== before) return
        const { task: merged, newCommentIds: added } = mergePolledThread(before, fresh)
        if (merged === before) return
        setTask(merged)
        if (added.length) {
          setNewCommentIds((prev) => new Set([...prev, ...added]))
          fetch(`/api/marketing/tasks/${taskId}/read`, { method: 'POST' }).catch(() => {})
        }
      } catch {}
    }, POLL_MS)
    return () => clearInterval(id)
  }, [taskId])

  useEffect(() => {
    if (!taskId) return
    let active = true
    setNewCommentIds(new Set())
    setTask(null)
    setLoading(true)
    setError(null)
    fetch(`/api/marketing/tasks/${taskId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return
        if (data.error) {
          setError(data.error)
          return
        }
        setTask(data)
        fetch(`/api/marketing/tasks/${taskId}/read`, { method: 'POST' })
          .then(() => { if (active) onOpened?.(taskId) })
          .catch(() => {})
      })
      .catch(() => {
        if (active) setError('Failed to load task')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [taskId])

  const showingPlaceholder = loading || !!error || !task

  // Placeholder (loading/error) has no TaskFormModal to handle Esc, so handle it here.
  useEffect(() => {
    if (!taskId || !showingPlaceholder) return
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [taskId, showingPlaceholder, onClose])

  if (!taskId) return null

  if (showingPlaceholder) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6" onClick={onClose}>
        <div className="w-full max-w-7xl rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="text-xl font-bold text-slate-900">Edit Task</h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-6">
            {loading && (
              <div className="space-y-4">
                <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-36 animate-pulse rounded-lg bg-slate-100" />
              </div>
            )}
            {!loading && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error ?? 'Task not found'}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <TaskFormModal
      open={true}
      mode="edit"
      task={task}
      newCommentIds={newCommentIds}
      onClose={onClose}
      onSaved={(savedTask) => {
        setTask(savedTask)
        onTaskUpdated?.(savedTask)
      }}
      onDeleted={onTaskDeleted}
    />
  )
}
