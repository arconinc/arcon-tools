'use client'

import Link from 'next/link'
import type { CrmContact, CrmRepType } from '@/types'

const GROUPS: { type: CrmRepType | null; title: string }[] = [
  { type: 'outside', title: 'Outside Sales Rep' },
  { type: 'inside', title: 'Inside Sales Rep' },
  { type: null, title: 'Other Contacts' },
]

/** The supplier's linked contacts, grouped by rep type. */
export function SupplierReps({ contacts, onAdd, onTypeChange }: {
  contacts: CrmContact[]
  onAdd: (type: CrmRepType) => void
  onTypeChange: (contactId: string, type: CrmRepType | null) => void
}) {
  return (
    <>
      {GROUPS.map(({ type, title }) => {
        const people = contacts.filter((c) => (c.rep_type ?? null) === type)
        if (!type && people.length === 0) return null
        return (
          <section key={title} className="bg-white border border-slate-200 rounded-2xl">
            <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-100 rounded-t-2xl">
              <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
              {type && <button type="button" onClick={() => onAdd(type)} className="text-xs font-semibold text-purple-700 hover:text-purple-900">+ Add contact</button>}
            </div>
            <ul className="px-5 py-2 divide-y divide-slate-100">
              {people.length === 0 && <li className="py-2 text-sm text-slate-400">—</li>}
              {people.map((c) => (
                <li key={c.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-800">
                  <Link href={`/sales/contacts/${c.id}`} className="font-semibold text-purple-700 hover:underline">{`${c.first_name} ${c.last_name}`.trim()}</Link>
                  {c.title && <span className="text-slate-500">{c.title}</span>}
                  {c.email && <a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a>}
                  {c.phone && <span>{c.phone}</span>}
                  <select
                    aria-label={`Rep type for ${c.first_name} ${c.last_name}`}
                    value={c.rep_type ?? ''}
                    onChange={(e) => onTypeChange(c.id, (e.target.value || null) as CrmRepType | null)}
                    className="ml-auto px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">No rep type</option>
                    <option value="outside">Outside sales rep</option>
                    <option value="inside">Inside sales rep</option>
                  </select>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
