'use client'

interface CrmDetailActionsProps {
  onCreateTask: () => void
  extraAction?: { label: string; onClick: () => void }
}

// Individual buttons rather than an "Actions" dropdown. Shared by the customer, contact, opportunity and supplier headers.
export function CrmDetailActions({ onCreateTask, extraAction }: CrmDetailActionsProps) {
  const base = 'px-3 py-1.5 border text-sm font-semibold rounded-lg transition-colors'
  const isDelete = extraAction ? /^delete/i.test(extraAction.label) : false
  return (
    <div className="flex flex-shrink-0 items-center gap-2">
      <button type="button" onClick={onCreateTask} className={`${base} border-slate-300 text-slate-700 hover:bg-slate-50`}>
        Create Task
      </button>
      {extraAction && (
        <button
          type="button"
          onClick={extraAction.onClick}
          className={`${base} ${isDelete ? 'border-red-200 text-red-700 hover:bg-red-50' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
        >
          {extraAction.label}
        </button>
      )}
    </div>
  )
}
