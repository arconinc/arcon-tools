'use client'

import { useCallback, useEffect, useState } from 'react'

/** Which record is open in the list's detail modal, mirrored in `?open=ID` so links can open it. */
export function useDetailModal(onClosed?: () => void) {
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => { setOpenId(new URLSearchParams(window.location.search).get('open')) }, [])
  const open = useCallback((id: string) => {
    setOpenId(id)
    window.history.replaceState(null, '', `?open=${id}`)
  }, [])
  const close = useCallback(() => {
    setOpenId(null)
    window.history.replaceState(null, '', window.location.pathname)
    onClosed?.() // e.g. refetch: the record may have been edited, closed or deleted
  }, [onClosed])
  return { openId, open, close }
}
