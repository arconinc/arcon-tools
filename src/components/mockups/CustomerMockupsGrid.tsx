'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type SavedConcept = {
  id: string
  title: string
  status: 'draft' | 'ready_to_share' | 'email_sent' | 'revised' | 'archived'
  current_version: number
  updated_at: string
  version: {
    requirements: { quantity?: number | null; occasion?: string | null; budget_target_dollars?: number | null }
    catalog_snapshot: { style?: { style_number?: string }; color?: { name?: string } }
    rendered_views: { image_url?: string }[]
  } | null
}

const STATUS: Record<SavedConcept['status'], { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'border-blue-200 bg-blue-50 text-blue-700' },
  ready_to_share: { label: 'Ready to share', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  email_sent: { label: 'Email sent', className: 'border-green-200 bg-green-50 text-green-700' },
  revised: { label: 'Revised', className: 'border-purple-200 bg-purple-50 text-purple-700' },
  archived: { label: 'Archived', className: 'border-slate-200 bg-slate-50 text-slate-600' },
}

/** Saved before concepts existed (hat_mockups). Read-only. */
type OldMockup = { id: string; title: string; image_url: string; realism_image_url: string | null; created_at: string }

/** Versioned Richardson concepts on the customer record. */
export function CustomerMockupsGrid({ customerId }: { customerId: string }) {
  const router = useRouter()
  const [items, setItems] = useState<SavedConcept[] | null>(null)
  const [oldMockups, setOldMockups] = useState<OldMockup[]>([])
  const [workingId, setWorkingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/marketing/hat-concepts?customer_id=${customerId}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Could not load hat concepts'))))
      .then(setItems)
      .catch((reason) => {
        setItems([])
        setError(reason.message)
      })
  }, [customerId])

  useEffect(() => {
    fetch(`/api/marketing/mockups?customer_id=${customerId}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Could not load earlier mockups'))))
      .then(setOldMockups)
      .catch((reason) => setError(reason.message))
  }, [customerId])

  async function duplicate(id: string) {
    setWorkingId(id)
    setError(null)
    try {
      const response = await fetch(`/api/marketing/hat-concepts/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'duplicate' }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? 'Could not duplicate concept')
      router.push(`/marketing/mockups?concept_id=${data.id}`)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setWorkingId(null)
    }
  }

  return (
    <div className="space-y-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Hat concepts{items ? ` (${items.length})` : ''}</h2>
          <p className="mt-0.5 text-xs text-slate-500">Versioned Richardson designs and customer-sharing history.</p>
        </div>
        <Link href={`/marketing/mockups?customer_id=${customerId}`} className="rounded-lg bg-purple-700 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-purple-800 focus:outline-none focus:ring-2 focus:ring-purple-300">New concept</Link>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {items === null && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading concepts">
          {[0, 1, 2].map((item) => <div key={item} className="h-64 animate-pulse rounded-[10px] border border-purple-100 bg-purple-50/60" />)}
        </div>
      )}
      {items?.length === 0 && <div className="rounded-[10px] border border-purple-100 bg-white p-8 text-center text-sm text-slate-600">No hat concepts have been saved for this customer yet.</div>}
      {!!items?.length && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((concept) => {
            const view = concept.version?.rendered_views?.[0]
            const requirements = concept.version?.requirements
            const status = STATUS[concept.status]
            return (
              <article key={concept.id} className="overflow-hidden rounded-[10px] border border-purple-100 bg-white">
                {view?.image_url ? <img src={view.image_url} alt={concept.title} className="aspect-square w-full bg-white object-contain" /> : <div className="grid aspect-square place-items-center bg-purple-50 text-sm text-purple-900/70">Concept image unavailable</div>}
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900" title={concept.title}>{concept.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Version {concept.current_version} · {new Date(concept.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${status.className}`}>{status.label}</span>
                  </div>
                  {(requirements?.occasion || requirements?.quantity) && <p className="text-xs text-slate-600">{[requirements.occasion, requirements.quantity ? `${requirements.quantity} hats` : null].filter(Boolean).join(' · ')}</p>}
                  <div className="flex items-center gap-2">
                    <Link href={`/marketing/mockups?concept_id=${concept.id}`} className="rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800">Open and revise</Link>
                    <button type="button" onClick={() => duplicate(concept.id)} disabled={workingId === concept.id} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">{workingId === concept.id ? 'Duplicating…' : 'Duplicate'}</button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {oldMockups.length > 0 && (
        <>
          <h3 className="pt-2 text-sm font-semibold text-slate-700">Earlier mockups ({oldMockups.length})</h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {oldMockups.map((mockup) => (
              <a key={mockup.id} href={mockup.realism_image_url ?? mockup.image_url} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-[10px] border border-purple-100 bg-white hover:border-purple-300">
                <img src={mockup.realism_image_url ?? mockup.image_url} alt={mockup.title} className="aspect-square w-full bg-white object-contain" />
                <div className="p-3 text-sm">
                  <div className="truncate font-semibold text-slate-800" title={mockup.title}>{mockup.title}</div>
                  <div className="text-xs text-slate-500">{new Date(mockup.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                </div>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
