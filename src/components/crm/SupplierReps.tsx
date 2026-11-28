'use client'

import Link from 'next/link'
import type { CrmContact, CrmRepType } from '@/types'

const GROUPS: { type: CrmRepType | null; title: string }[] = [
  { type: 'outside', title: 'Outside Sales Rep' },
  { type: 'inside', title: 'Inside Sales Rep' },
  { type: null, title: 'Other Contacts' },
]

/** The supplier's linked contacts in one card, grouped by rep type. */
export function SupplierReps({ contacts, onAdd, onTypeChange }: {
  contacts: CrmContact[]
  onAdd: () => void
  onTypeChange: (contactId: string, type: CrmRepType | null) => void
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl">
      <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-100 rounded-t-2xl">
        <h2 className="text-sm font-semibold text-slate-700">Contacts</h2>
        <button type="button" onClick={onAdd} className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-purple-50 hover:text-purple-700">+ Add contact</button>
      </div>
      <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
        {GROUPS.map(({ type, title }) => {
          const people = contacts.filter((c) => (c.rep_type ?? null) === type)
          if (!type && people.length === 0) return null
          return (
            <div key={title} className={`min-w-0 ${type ? '' : 'md:col-span-2 border-t border-slate-100 pt-3'}`}>
              <h3 className="text-sm font-semibold text-slate-700 mb-1">{title}</h3>
              {people.length === 0 && <p className="text-sm text-slate-400">— None assigned</p>}
              <ul className="divide-y divide-slate-100">
                {people.map((c) => (
                  <li key={c.id} className="py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-800">
                    <Link href={`/sales/contacts/${c.id}`} className="font-semibold text-purple-700 hover:underline">{`${c.first_name} ${c.last_name}`.trim()}</Link>
                    {c.title && <span className="text-slate-500">{c.title}</span>}
                    {c.email && <a href={`mailto:${c.email}`} className="hover:underline [overflow-wrap:anywhere]">{c.email}</a>}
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
            </div>
          )
        })}
      </div>
    </section>
  )
}
