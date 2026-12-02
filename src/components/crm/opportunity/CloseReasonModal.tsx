'use client'

import { useEffect, useState } from 'react'

export function CloseReasonModal({
  result,
  onConfirm,
  onCancel,
}: {
  result: 'won' | 'lost'
  onConfirm: (reason: string, completeTasks: boolean) => void
  onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const [completeTasks, setCompleteTasks] = useState(true)
  const isWon = result === 'won'

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault() // tells a modal underneath (opportunity detail) that Esc is already handled
      onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">
          {isWon ? '🏆 Close as Won' : '❌ Close as Lost'}
        </h2>
        <p className="text-sm text-slate-500 mb-4">
          {isWon
            ? 'What led to winning this opportunity?'
            : 'What was the reason for losing this opportunity?'}
        </p>
        <textarea
          autoFocus
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={isWon ? 'e.g. Customer accepted our quote' : 'e.g. Lost to competitor on price'}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 resize-none mb-3"
        />
        <label className="flex items-center gap-2 text-sm text-slate-700 mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={completeTasks}
            onChange={(e) => setCompleteTasks(e.target.checked)}
            className="rounded border-slate-300 text-purple-600 focus:ring-purple-400"
          />
          Mark all tasks associated with this opportunity completed?
        </label>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(reason.trim(), completeTasks)}
            className={`px-4 py-2 text-sm font-semibold rounded-xl text-white transition-colors ${
              isWon ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {isWon ? 'Mark as Won' : 'Mark as Lost'}
          </button>
        </div>
      </div>
    </div>
  )
}
