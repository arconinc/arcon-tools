import type { CrmNote } from '@/lib/crm/notes'
import { formatDate } from '@/lib/format'

export function CrmNotesList({ notes }: { notes: CrmNote[] }) {
  if (!notes.length) return null
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 bg-slate-50">
        <h2 className="text-sm font-semibold text-slate-700">Notes ({notes.length})</h2>
      </div>
      <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
        {notes.map((n) => (
          <li key={n.id} className="px-5 py-4">
            {n.title && <h3 className="text-sm font-semibold text-slate-800">{n.title}</h3>}
            <p className="text-xs text-slate-500">{[n.author, formatDate(n.created_at)].filter(Boolean).join(' · ')}</p>
            {n.body && <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap break-words">{n.body}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
