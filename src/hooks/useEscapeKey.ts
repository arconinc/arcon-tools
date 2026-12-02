'use client'

import { useEffect, useRef } from 'react'

/** Calls onEscape when Esc is pressed while `active`. Marks the key handled so a modal underneath stays open. */
export function useEscapeKey(onEscape: () => void, active = true) {
  const ref = useRef(onEscape)
  useEffect(() => { ref.current = onEscape })
  useEffect(() => {
    if (!active) return
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      ref.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [active])
}
