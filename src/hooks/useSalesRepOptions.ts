'use client'

import { useEffect, useState } from 'react'
import { SALES_TEAMS, teamValue } from '@/lib/crm/customer-rep-filter'

type U = { id: string; display_name: string }

// Teams first, then reps (the sales group plus anyone on a team). teamMembers is null until loaded.
export function useSalesRepOptions() {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([])
  const [teamMembers, setTeamMembers] = useState<Record<string, string[]> | null>(null)

  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const members = (key: string): Promise<U[]> =>
      fetch(`/api/marketing/access-groups/${key}/users`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
        .catch(() => { setFailed(true); return [] })

    Promise.all([members('sales'), ...SALES_TEAMS.map((t) => members(t.key))]).then(([sales, ...teams]) => {
      const reps = new Map([sales, ...teams].flat().map((u) => [u.id, u.display_name]))
      setTeamMembers(Object.fromEntries(SALES_TEAMS.map((t, i) => [t.key, teams[i].map((u) => u.id)])))
      setOptions([
        ...SALES_TEAMS.filter((_, i) => teams[i].length > 0).map((t) => ({ value: teamValue(t.key), label: t.label })),
        ...[...reps].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
      ])
    })
  }, [])

  return { options, teamMembers, failed }
}
