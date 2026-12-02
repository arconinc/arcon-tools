// Hover card for a pipeline stage: bold name plus a one-line description. CSS-only, so it works inside table rows.
// ponytail: wording is a first draft; edit STAGE_DESCRIPTIONS to match how the sales team talks about each stage.
import type { ReactNode } from 'react'

export const STAGE_DESCRIPTIONS: Record<string, string> = {
  'Send Quote': 'Build the quote and send it to the customer.',
  'Follow Up on Quote': 'The quote is out. Check in with the customer until they decide.',
  'Quote Accepted': 'The customer said yes. Confirm the details and place the order.',
  'Send Thank You Email': 'The order is moving. Send the customer a thank-you.',
}

export function StageTip({ stage, children, className = '' }: { stage: string; children: ReactNode; className?: string }) {
  return (
    <div className={`group/tip relative ${className}`}>
      {children}
      <div
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 hidden w-56 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-left shadow-lg group-hover/tip:block"
      >
        <div className="text-xs font-semibold text-white">{stage}</div>
        <div className="mt-0.5 text-xs font-normal normal-case leading-snug text-slate-300">{STAGE_DESCRIPTIONS[stage] ?? ''}</div>
      </div>
    </div>
  )
}
