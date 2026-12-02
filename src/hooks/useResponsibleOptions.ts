'use client'

import { useEffect, useState } from 'react'
import { buildResponsibleOptions, type ResponsibleOption } from '@/lib/crm/responsible-options'

export function useResponsibleOptions() {
  const [options, setOptions] = useState<ResponsibleOption[]>([])
  useEffect(() => {
    const list = (url: string) => fetch(url).then((r) => r.json()).then((d) => (Array.isArray(d) ? d : [])).catch(() => [])
    Promise.all([list('/api/marketing/assignment-pools/sales/users'), list('/api/marketing/users')])
      .then(([roster, all]) => setOptions(buildResponsibleOptions(roster, all)))
  }, [])
  return options
}
