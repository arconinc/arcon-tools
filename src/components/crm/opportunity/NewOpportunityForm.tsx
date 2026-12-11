'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import EntitySearchPicker from '@/components/crm/EntitySearchPicker'
import { STAGES } from '@/components/crm/opportunity/PipelineBar'
import { useResponsibleOptions } from '@/hooks/useResponsibleOptions'

type CustomerContact = { id: string; first_name: string; last_name: string; title: string | null }

type CreateForm = {
  name: string
  customer_id: string
  customer_name: string
  contact_id: string
  responsible_user_id: string
  pipeline_stage: string
  value: string
  probability: string
  status: string
  category: string
  forecast_close_date: string
  description: string
}

export const OPPORTUNITY_CATEGORIES = [
  'Apparel', 'Packaging Product', 'Print Product',
  'Promotional Product', 'Signage', 'Store/Ecommerce Build',
]

export function NewOpportunityForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const responsibleOptions = useResponsibleOptions()

  const [createForm, setCreateForm] = useState<CreateForm>({
    name: '',
    customer_id: searchParams.get('customer_id') ?? '',
    customer_name: searchParams.get('customer_name') ?? '',
    contact_id: '',
    responsible_user_id: '',
    pipeline_stage: '',
    value: '',
    probability: '',
    status: 'open',
    category: '',
    forecast_close_date: '',
    description: '',
  })
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Contacts for the selected customer, for the contact dropdown
  const [customerContacts, setCustomerContacts] = useState<CustomerContact[]>([])
  useEffect(() => {
    if (!createForm.customer_id) { setCustomerContacts([]); return }
    let active = true
    fetch(`/api/marketing/contacts?customer_id=${encodeURIComponent(createForm.customer_id)}&limit=200`)
      .then((r) => r.json())
      .then((data) => { if (active) setCustomerContacts(Array.isArray(data.contacts) ? data.contacts : []) })
      .catch(() => { if (active) setCustomerContacts([]) })
    return () => { active = false }
  }, [createForm.customer_id])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!createForm.name.trim()) { setCreateError('Name is required'); return }
    if (!createForm.customer_id.trim()) { setCreateError('Customer is required'); return }
    setCreating(true)
    setCreateError(null)
    try {
      const res = await fetch('/api/marketing/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createForm.name.trim(),
          customer_id: createForm.customer_id.trim(),
          contact_id: createForm.contact_id || null,
          responsible_user_id: createForm.responsible_user_id || null,
          pipeline_stage: createForm.pipeline_stage || null,
          value: createForm.value ? Number(createForm.value) : null,
          probability: createForm.probability ? Number(createForm.probability) : null,
          status: createForm.status || 'open',
          category: createForm.category || null,
          forecast_close_date: createForm.forecast_close_date || null,
          description: createForm.description || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setCreateError(data.error ?? 'Create failed'); return }
      router.push(`/sales/opportunities?open=${data.id}`)
    } finally {
      setCreating(false)
    }
  }

  const label = 'block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'
  const input = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400'

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <Link href="/sales/opportunities" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-6">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Opportunities
      </Link>
      <h1 className="text-2xl font-bold text-slate-900 mb-6">New Opportunity</h1>
      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        {createError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{createError}</div>
        )}

        <div>
          <label className={label}>Opportunity Name <span className="text-red-500">*</span></label>
          <input type="text" value={createForm.name} required
            onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
            className={input} />
        </div>

        <div>
          <label className={label}>User Responsible</label>
          <select value={createForm.responsible_user_id}
            onChange={(e) => setCreateForm((p) => ({ ...p, responsible_user_id: e.target.value }))}
            className={`${input} bg-white`}>
            <option value="">— Unassigned —</option>
            {responsibleOptions.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </div>

        <EntitySearchPicker
          label="Customer"
          apiPath="/api/marketing/customers"
          resultsKey="customers"
          value={createForm.customer_id || null}
          displayName={createForm.customer_name || null}
          onSelect={(id, name) => setCreateForm((p) => ({ ...p, customer_id: id ?? '', customer_name: name ?? '', contact_id: '' }))}
          required
          placeholder="Search customers…"
        />

        <div>
          <label className={label}>Contact</label>
          <select value={createForm.contact_id} disabled={!createForm.customer_id}
            onChange={(e) => setCreateForm((p) => ({ ...p, contact_id: e.target.value }))}
            className={`${input} bg-white disabled:bg-slate-50 disabled:text-slate-400`}>
            <option value="">{createForm.customer_id ? '— None —' : 'Select a customer first'}</option>
            {customerContacts.map((c) => (
              <option key={c.id} value={c.id}>
                {[c.first_name, c.last_name].filter(Boolean).join(' ')}{c.title ? ` (${c.title})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Pipeline Stage</label>
            <select value={createForm.pipeline_stage}
              onChange={(e) => setCreateForm((p) => ({ ...p, pipeline_stage: e.target.value }))}
              className={`${input} bg-white`}>
              <option value="">— Select —</option>
              {STAGES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Category</label>
            <select value={createForm.category}
              onChange={(e) => setCreateForm((p) => ({ ...p, category: e.target.value }))}
              className={`${input} bg-white`}>
              <option value="">— Select —</option>
              {OPPORTUNITY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Value ($)</label>
            <input type="number" min="0" step="0.01" value={createForm.value}
              onChange={(e) => setCreateForm((p) => ({ ...p, value: e.target.value }))} className={input} />
          </div>
          <div>
            <label className={label}>Probability (%)</label>
            <input type="number" min="0" max="100" value={createForm.probability}
              onChange={(e) => setCreateForm((p) => ({ ...p, probability: e.target.value }))} className={input} />
          </div>
        </div>

        <div>
          <label className={label}>Forecast Close Date</label>
          <input type="date" value={createForm.forecast_close_date}
            onChange={(e) => setCreateForm((p) => ({ ...p, forecast_close_date: e.target.value }))} className={input} />
        </div>

        <div>
          <label className={label}>Description</label>
          <textarea rows={3} value={createForm.description}
            onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
            className={`${input} resize-none`} />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={creating}
            className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-colors">
            {creating ? 'Creating…' : 'Create Opportunity'}
          </button>
          <Link href="/sales/opportunities" className="px-5 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
