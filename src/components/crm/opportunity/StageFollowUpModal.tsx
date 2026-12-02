'use client'

import { useEffect, useState } from 'react'
import { defaultFollowUpDate, type StageFollowUp } from '@/lib/crm/stage-followups'

// Offered after an opportunity moves to a new stage. The user picks a date or skips.
export function StageFollowUpModal({
  stage,
  followUp,
  saving,
  onCreate,
  onSkip,
}: {
  stage: string
  followUp: StageFollowUp
  saving: boolean
  onCreate: (dueDate: string) => void
  onSkip: () => void
}) {
  const [date, setDate] = useState(() => defaultFollowUpDate(stage))

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault() // tells a modal underneath (opportunity detail) that Esc is already handled
      onSkip()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onSkip])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">Create a follow-up task?</h2>
        <p className="text-sm text-slate-500 mb-4">Moved to {stage}. We can add a reminder for you on this opportunity.</p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 mb-4">
          <div className="text-sm font-semibold text-slate-800">{followUp.title}</div>
          <div
            className="mt-1 text-xs text-slate-600 leading-relaxed [&_p]:mb-1.5"
            dangerouslySetInnerHTML={{ __html: followUp.description }}
          />
        </div>
        <label className="block text-xs font-medium text-slate-600 mb-1" htmlFor="followup-date">Due date</label>
        <input
          id="followup-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 mb-4"
        />
        <div className="flex gap-3 justify-end">
          <button
            onClick={onSkip}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors"
          >
            No thanks
          </button>
          <button
            onClick={() => onCreate(date)}
            disabled={saving || !date}
            className="px-4 py-2 text-sm font-semibold rounded-xl text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Creating…' : 'Create task'}
          </button>
        </div>
      </div>
    </div>
  )
}
