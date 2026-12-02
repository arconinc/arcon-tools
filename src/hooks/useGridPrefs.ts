'use client'

import { useEffect, useState } from 'react'
import { useAppUser } from '@/components/layout/AppShell'

/**
 * Per-user saved grid state (filters + sort) in localStorage. Once the signed-in user is known the saved state is
 * handed to `apply` (set your page state there); `ready` then flips and every later change to `current` is saved.
 * Fetch only when `ready`, so the first request already uses the saved filters.
 */
export function useGridPrefs<T>(keyPrefix: string, parse: (raw: string | null) => T, current: T, apply: (saved: T) => void) {
  const { user } = useAppUser()
  const key = user ? keyPrefix + user.id : null
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!key) return
    let raw: string | null = null
    try { raw = window.localStorage.getItem(key) } catch {}
    apply(parse(raw)) // same batch as setReady, so the first save below already sees the applied state
    setReady(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const serialized = JSON.stringify(current)
  useEffect(() => {
    if (!ready || !key) return
    try { window.localStorage.setItem(key, serialized) } catch {}
  }, [ready, key, serialized])

  return { ready }
}
