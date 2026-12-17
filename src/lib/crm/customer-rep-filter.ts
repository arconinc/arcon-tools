// Customers grid "Sales Rep / Team" filter. A team is an access group; its option shows once that group has members.
export const SALES_TEAMS = [
  { key: 'dream_team', label: 'Dream Team' },
  { key: 'team_az', label: 'Team AZ' },
]

export const teamValue = (key: string) => `team:${key}`

// Matches no customer: a selected team with no members must not fall through to "everyone".
const NO_ONE = '00000000-0000-0000-0000-000000000000'

/** Expands selected rep ids and team values into the user ids to filter by. */
export function resolveRepFilter(selected: string[], teamMembers: Record<string, string[]>): string[] {
  const ids = new Set(
    selected.flatMap((v) => (v.startsWith('team:') ? (teamMembers[v.slice('team:'.length)] ?? []) : [v])),
  )
  return selected.length > 0 && ids.size === 0 ? [NO_ONE] : [...ids]
}
