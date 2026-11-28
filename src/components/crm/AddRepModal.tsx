'use client'

import { useState } from 'react'
import { Modal, toast } from '@/components/ui'
import TagPicker from '@/components/crm/TagPicker'
import { formatPhoneInput } from '@/lib/phone'
import type { CrmContact, CrmRepType } from '@/types'

const inputCls = 'w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white'
const labelCls = 'block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5'

/** Creates a contact linked to the supplier without leaving the page. Mount it only while open. */
export function AddRepModal({ vendorId, repType, onClose, onCreated }: {
  vendorId: string
  repType: CrmRepType
  onClose: () => void
  onCreated: (contact: CrmContact) => void
}) {
  const [form, setForm] = useState({ first_name: '', last_name: '', title: '', email: '', phone: '', rep_type: repType })
  const [tagIds, setTagIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form.first_name.trim() || !form.last_name.trim()) { setError('First and last name are required'); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/marketing/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          title: form.title.trim() || null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          rep_type: form.rep_type,
          type_of_contact: 'Vendor',
          vendor_id: vendorId,
          tag_ids: tagIds,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Could not save the contact'); return }
      toast(`${data.first_name} ${data.last_name} added`, 'success')
      onCreated(data)
      onClose()
    } catch {
      setError('Could not save the contact')
    } finally { setSaving(false) }
  }

  function input(name: 'first_name' | 'last_name' | 'title' | 'email' | 'phone', label: string, type = 'text') {
    return (
      <label>
        <span className={labelCls}>{label}</span>
        <input
          type={type}
          value={form[name]}
          onChange={(e) => setForm((p) => ({ ...p, [name]: name === 'phone' ? formatPhoneInput(e.target.value) : e.target.value }))}
          className={inputCls}
        />
      </label>
    )
  }

  return (
    <Modal open onClose={onClose} title="Add Contact">
      <form onSubmit={save} className="space-y-3">
        {error && <div role="alert" className="p-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          {input('first_name', 'First Name *')}
          {input('last_name', 'Last Name *')}
        </div>
        {input('title', 'Title / Role')}
        {input('email', 'Email', 'email')}
        {input('phone', 'Phone', 'tel')}
        <label className="block">
          <span className={labelCls}>Sales Rep Type</span>
          <select value={form.rep_type} onChange={(e) => setForm((p) => ({ ...p, rep_type: e.target.value as CrmRepType }))} className={inputCls}>
            <option value="outside">Outside sales rep</option>
            <option value="inside">Inside sales rep</option>
          </select>
        </label>
        <div>
          <span className={labelCls}>Tags</span>
          <TagPicker value={tagIds} onChange={setTagIds} placeholder="Add tags…" />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-purple-700 hover:bg-purple-800 text-white rounded-lg disabled:opacity-60">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
