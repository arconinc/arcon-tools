'use client'

import { useEffect, type ReactNode } from 'react'

/** Large scrollable modal that keeps the list visible behind it. Esc, a click outside, or the content's own Close button closes it. */
export function DetailModal({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  // window (not document) so a modal opened inside the detail gets Esc first (it marks the key handled) and this one stays open.
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} className="mx-auto my-6 w-full max-w-6xl rounded-2xl bg-slate-50 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
