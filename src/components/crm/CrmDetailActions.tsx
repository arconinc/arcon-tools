'use client'

interface CrmDetailActionsProps {
  onCreateTask: () => void
  extraAction?: { label: string; onClick: () => void }
  externalAction?: {
    label: string
    href: string | null
    title?: string
    disabledTitle: string
  }
}

// Individual buttons rather than an "Actions" dropdown. Shared by the customer, contact, opportunity and supplier headers.
export function CrmDetailActions({ onCreateTask, extraAction, externalAction }: CrmDetailActionsProps) {
  const base = 'px-3 py-1.5 border text-sm font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2'
  const isDelete = extraAction ? /^delete/i.test(extraAction.label) : false
  return (
    <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2">
      <button type="button" onClick={onCreateTask} className={`${base} border-slate-300 text-slate-700 hover:bg-slate-50`}>
        Create Task
      </button>
      {externalAction && (
        externalAction.href ? (
          <a
            href={externalAction.href}
            target="_blank"
            rel="noopener noreferrer"
            title={externalAction.title}
            className={`${base} border-slate-300 text-slate-700 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700`}
          >
            {externalAction.label}
          </a>
        ) : (
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${externalAction.label}. ${externalAction.disabledTitle}`}
            title={externalAction.disabledTitle}
            className={`${base} cursor-not-allowed border-slate-200 text-slate-400`}
          >
            {externalAction.label}
          </button>
        )
      )}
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
