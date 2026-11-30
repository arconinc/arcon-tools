'use client'

import Link from 'next/link'
import { formatDate } from '@/lib/format'

export type CompletedTask = { id: string; title: string; updated_at: string; assigned_to_name: string | null }

// Completed history under a record's open tasks. The board link shows all of them.
export function CompletedTasks({ tasks, total, boardHref }: { tasks: CompletedTask[]; total: number; boardHref: string }) {
  if (total === 0) return null
  return (
    <details className="border-t border-slate-100">
      <summary className="px-5 py-3 text-xs font-semibold text-slate-500 cursor-pointer">Completed ({total})</summary>
      <div className="divide-y divide-slate-100">
        {tasks.map((t) => (
          <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center gap-2 flex-wrap px-5 py-2.5 hover:bg-slate-50">
            <span className="flex-1 min-w-0 truncate text-sm text-slate-600">{t.title}</span>
            <span className="text-xs text-slate-400 whitespace-nowrap">{t.assigned_to_name ?? 'Unassigned'}</span>
            <span className="text-xs text-slate-400 whitespace-nowrap">{formatDate(t.updated_at)}</span>
          </Link>
        ))}
      </div>
      <div className="px-5 py-2.5 text-xs">
        <Link href={boardHref} className="text-purple-700 hover:underline">View all tasks →</Link>
      </div>
    </details>
  )
}
