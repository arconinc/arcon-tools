// "User Responsible" choices for opportunities. Dream Team / Team AZ are labels on Aaron's and Alex's own users;
// there is no membership model behind them yet. Brooke and Chloe are added even if they aren't in the sales roster.
// Matched by display_name (Alex's user is stored as "Alex DePallo").
export const RESPONSIBLE_LABELS: Record<string, string> = {
  'Aaron Wheatcraft': 'Aaron Wheatcraft (Dream Team)',
  'Alex DePallo': 'Alex DiPaolo (Team AZ)',
}

const EXTRA_NAMES = ['Brooke Bowlin', 'Chloe McKinney']

type U = { id: string; display_name: string }
export type ResponsibleOption = { id: string; label: string }

export const responsibleLabel = (name: string | null | undefined) => (name ? (RESPONSIBLE_LABELS[name] ?? name) : null)

export function buildResponsibleOptions(roster: U[], allUsers: U[]): ResponsibleOption[] {
  const byId = new Map<string, U>()
  for (const u of roster) byId.set(u.id, u)
  for (const u of allUsers) if (EXTRA_NAMES.includes(u.display_name)) byId.set(u.id, u)
  return [...byId.values()]
    .map((u) => ({ id: u.id, label: responsibleLabel(u.display_name)! }))
    .sort((a, b) => a.label.localeCompare(b.label))
}
