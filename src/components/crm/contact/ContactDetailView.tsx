'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TagPicker from '@/components/crm/TagPicker'
import EntitySearchPicker from '@/components/crm/EntitySearchPicker'
import { PlacesAddressAutocomplete } from '@/components/crm/PlacesAddressAutocomplete'
import { CreateTaskModal } from '@/components/crm/CreateTaskModal'
import { CompletedTasks, type CompletedTask } from '@/components/crm/CompletedTasks'
import { CrmDetailActions } from '@/components/crm/CrmDetailActions'
import { useAppUser } from '@/components/layout/AppShell'
import { TaskCreatedToast } from '@/components/crm/TaskCreatedToast'
import { formatPhoneInput } from '@/lib/phone'
import { taskStatusBadge, opportunityStatusBadge } from '@/lib/badges'
import { formatDate } from '@/lib/format'
import { CrmNotesList } from '@/components/crm/CrmNotesList'
import type { CrmNote } from '@/lib/crm/notes'
import type { PlacesAddress } from '@/lib/google-places'
import { buildGmailSearchUrl } from '@/lib/gmail-search'
import { ADDRESS_TYPE_LABELS, addressHeading, filledFields, hasAnyAddress } from '@/lib/crm/contact-address'
import { NewContactAddresses } from '@/components/crm/contact/NewContactAddresses'

type DropdownUser = { id: string; display_name: string; email: string }
type TagOption = { id: string; name: string; color: string }

type ContactDetail = {
  id: string; first_name: string; last_name: string; title: string | null; email: string | null
  phone: string | null; home_phone: string | null; mobile_phone: string | null; other_phone: string | null
  linkedin: string | null
  mailing_address_type: string | null; other_address_type: string | null
  mailing_address1: string | null; mailing_address2: string | null; mailing_city: string | null
  mailing_state: string | null; mailing_zip: string | null; mailing_country: string | null
  other_address1: string | null; other_address2: string | null; other_city: string | null
  other_state: string | null; other_zip: string | null; other_country: string | null
  description: string | null; industry: string | null
  type_of_contact: 'Customer' | 'Vendor' | 'Prospect' | 'Partner' | 'Other'
  products_purchased: string | null; organization_website: string | null
  arcon_salesperson: string | null; contact_owner: string | null; tags: TagOption[]
  customer_id: string | null; vendor_id: string | null
  rep_type: 'inside' | 'outside' | null
  department: string | null
  created_by: string; created_at: string; updated_at: string
  customer: { id: string; name: string; website: string | null } | null
  vendor: { id: string; name: string; website: string | null } | null
  opportunities: { id: string; name: string; value: number | null; status: string; pipeline_stage: string | null; contact_id: string | null }[]
  files: { id: string; label: string; url: string; created_at: string }[]
  tasks: { id: string; title: string; status: string; priority: string; due_date: string | null; category: string | null; assigned_to: string | null; assigned_to_name: string | null }[]
  completed_tasks?: CompletedTask[]
  completed_tasks_total?: number
  crm_notes?: CrmNote[]
}

const TYPE_COLORS: Record<string, string> = {
  Customer: 'bg-blue-100 text-blue-800', Vendor: 'bg-orange-100 text-orange-800',
  Prospect: 'bg-yellow-100 text-yellow-800', Partner: 'bg-purple-100 text-purple-800',
  Other: 'bg-slate-100 text-slate-700',
}

function Field({ label, value, link, email }: { label: string; value: string | null | undefined; link?: boolean; email?: boolean }) {
  const display = value
    ? link
      ? <a href={value} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline break-all">{value.replace(/^https?:\/\//, '')}</a>
      : email
        ? <a href={`mailto:${value}`} className="text-purple-700 hover:underline">{value}</a>
        : <span>{value}</span>
    : <span className="text-slate-400">—</span>
  return (
    <div>
      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">{label}</div>
      <div className="text-sm text-slate-800">{display}</div>
    </div>
  )
}

function FI({ label, name, value, onChange, type = 'text' }: {
  label: string; name: string; value: string; onChange: (n: string, v: string) => void; type?: string
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(name, e.target.value)}
        className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white" />
    </div>
  )
}

// `prefill` seeds the new-contact form (from ?customer_id= / ?vendor_id= on the full page).
export function ContactDetailView({ id, onClose, modal = false, prefill }: { id: string; onClose: () => void; modal?: boolean; prefill?: { customer_id?: string | null; vendor_id?: string | null } }) {
  const router = useRouter()
  const { user: viewer } = useAppUser()
  const isNew = id === 'new'

  const [contact, setContact] = useState<ContactDetail | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [error, setError] = useState<string | null>(null)

  // Dropdown data
  const [crmUsers, setCrmUsers] = useState<DropdownUser[]>([])

  useEffect(() => {
    fetch('/api/marketing/users').then((r) => r.json()).then((users) => {
      if (Array.isArray(users)) setCrmUsers(users)
    })
  }, [])
  const [activeTab, setActiveTab] = useState<'details' | 'related' | 'activity'>('details')
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState<Partial<ContactDetail>>({})
  const [editCustomerName, setEditCustomerName] = useState<string | null>(null)
  const [editVendorName, setEditVendorName] = useState<string | null>(null)
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const [taskCreatedToastOpen, setTaskCreatedToastOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // Tags — always-editable, saves immediately
  const [tagIds, setTagIds] = useState<string[]>([])
  const [tagSaving, setTagSaving] = useState(false)

  useEffect(() => {
    if (contact) setTagIds((contact.tags ?? []).map((t) => t.id))
  }, [contact])

  async function handleTagsChange(newIds: string[]) {
    setTagIds(newIds)
    if (!contact?.id) return
    setTagSaving(true)
    try {
      await fetch(`/api/marketing/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tag_ids: newIds }),
      })
    } finally { setTagSaving(false) }
  }

  const [createForm, setCreateForm] = useState({
    first_name: '', last_name: '', title: '', email: '', phone: '',
    type_of_contact: 'Customer',
    rep_type: '',
    customer_id: prefill?.customer_id ?? '',
    vendor_id: prefill?.vendor_id ?? '',
  })
  const [createAddress, setCreateAddress] = useState<Record<string, string>>({})
  const [creating, setCreating] = useState(false)
  const [createVendorName, setCreateVendorName] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  useEffect(() => {
    if (isNew) return
    fetch(`/api/marketing/contacts/${id}`)
      .then((r) => r.json())
      .then((data) => { if (data.error) { setError(data.error); return } setContact(data) })
      .catch(() => setError('Failed to load contact'))
      .finally(() => setLoading(false))
  }, [id, isNew])

  // Soft delete: sets deleted_at. Nothing is erased.
  async function handleDeleteContact() {
    if (!contact) return
    if (!window.confirm(`Delete ${contact.first_name} ${contact.last_name}? Nothing is erased.`)) return
    const res = await fetch(`/api/marketing/contacts/${contact.id}`, { method: 'DELETE' })
    if (!res.ok) { alert('Delete failed'); return }
    onClose()
  }

  function startEdit() {
    if (!contact) return
    setEditForm({ ...contact })
    setEditCustomerName(contact.customer?.name ?? null)
    setEditVendorName(contact.vendor?.name ?? null)
    setEditing(true)
  }
  function cancelEdit() {
    setEditing(false)
    setEditForm({})
    setEditCustomerName(null)
    setEditVendorName(null)
  }
  const PHONE_FIELDS = new Set(['phone', 'home_phone', 'mobile_phone', 'other_phone'])
  function handleEditChange(field: string, value: string) {
    const formatted = PHONE_FIELDS.has(field) ? formatPhoneInput(value) : value
    setEditForm((prev) => ({ ...prev, [field]: formatted || null }))
  }

  function applyAddressToEdit(prefix: 'mailing' | 'other', address: PlacesAddress) {
    handleEditChange(`${prefix}_address1`, address.address1 ?? '')
    handleEditChange(`${prefix}_address2`, address.address2 ?? '')
    handleEditChange(`${prefix}_city`, address.city ?? '')
    handleEditChange(`${prefix}_state`, address.state ?? '')
    handleEditChange(`${prefix}_zip`, address.postalCode ?? '')
    handleEditChange(`${prefix}_country`, address.country ?? '')
  }

  function copyEditAddress(from: 'mailing' | 'other', to: 'mailing' | 'other') {
    const fields = ['address_type', 'address1', 'address2', 'city', 'state', 'zip', 'country'] as const
    fields.forEach((field) => {
      handleEditChange(`${to}_${field}`, (ef[`${from}_${field}` as keyof ContactDetail] as string) ?? '')
    })
  }

  async function saveEdit() {
    if (!contact) return
    setSaving(true)
    try {
      const res = await fetch(`/api/marketing/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      const data = await res.json()
      if (!res.ok) { alert(data.error ?? 'Save failed'); return }
      // Re-fetch full contact to get updated nested relations (customer, vendor)
      const full = await fetch(`/api/marketing/contacts/${contact.id}`).then((r) => r.json())
      if (!full.error) setContact(full)
      setEditing(false)
    } finally { setSaving(false) }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!createForm.first_name.trim() || !createForm.last_name.trim()) {
      setCreateError('First and last name are required'); return
    }
    setCreating(true); setCreateError(null)
    try {
      const res = await fetch('/api/marketing/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...filledFields(createAddress),
          first_name: createForm.first_name.trim(),
          last_name: createForm.last_name.trim(),
          title: createForm.title || null,
          email: createForm.email || null,
          phone: createForm.phone || null,
          type_of_contact: createForm.type_of_contact,
          customer_id: createForm.customer_id || null,
          vendor_id: createForm.vendor_id || null,
          rep_type: createForm.vendor_id ? createForm.rep_type || null : null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setCreateError(data.error ?? 'Create failed'); return }
      router.push(`/sales/contacts/${data.id}`)
    } finally { setCreating(false) }
  }

  if (isNew) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-6">
        <Link href="/sales/contacts" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-5">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          Contacts
        </Link>
        <h1 className="text-xl font-bold text-slate-900 mb-4">New Contact</h1>
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          {createError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{createError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">First Name <span className="text-red-500">*</span></label>
              <input type="text" value={createForm.first_name} onChange={(e) => setCreateForm((p) => ({ ...p, first_name: e.target.value }))} required
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Last Name <span className="text-red-500">*</span></label>
              <input type="text" value={createForm.last_name} onChange={(e) => setCreateForm((p) => ({ ...p, last_name: e.target.value }))} required
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Title / Role</label>
            <input type="text" value={createForm.title} onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Email</label>
              <input type="email" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Phone</label>
              <input type="tel" value={createForm.phone} onChange={(e) => setCreateForm((p) => ({ ...p, phone: formatPhoneInput(e.target.value) }))}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Type of Contact</label>
            <select value={createForm.type_of_contact} onChange={(e) => setCreateForm((p) => ({ ...p, type_of_contact: e.target.value }))}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
              <option>Customer</option><option value="Vendor">Supplier</option><option>Prospect</option><option>Partner</option><option>Other</option>
            </select>
          </div>
          <EntitySearchPicker
            label="Link to Customer"
            apiPath="/api/marketing/customers"
            resultsKey="customers"
            value={createForm.customer_id || null}
            displayName={null}
            onSelect={(id) => setCreateForm((p) => ({ ...p, customer_id: id ?? '' }))}
            placeholder="Search customers…"
          />
          <EntitySearchPicker
            label="Link to Supplier"
            apiPath="/api/marketing/vendors"
            resultsKey="vendors"
            value={createForm.vendor_id || null}
            displayName={createVendorName}
            onSelect={(id, name) => { setCreateForm((p) => ({ ...p, vendor_id: id ?? '' })); setCreateVendorName(name) }}
            placeholder="Search suppliers…"
          />
          {createForm.vendor_id && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Sales Rep Type</label>
              <select value={createForm.rep_type} onChange={(e) => setCreateForm((p) => ({ ...p, rep_type: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                <option value="">— None —</option>
                <option value="outside">Outside sales rep</option>
                <option value="inside">Inside sales rep</option>
              </select>
            </div>
          )}
          <NewContactAddresses values={createAddress} onChange={(k, v) => setCreateAddress((p) => ({ ...p, [k]: v }))} />
          <div className="flex gap-3 pt-1">
            <button type="submit" disabled={creating}
              className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60 transition-colors">
              {creating ? 'Creating…' : 'Create Contact'}
            </button>
            <Link href="/sales/contacts" className="px-5 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="px-6 py-5 animate-pulse space-y-3">
        <div className="h-5 bg-slate-100 rounded w-24" />
        <div className="h-24 bg-slate-100 rounded-2xl" />
        <div className="h-64 bg-slate-100 rounded-2xl" />
      </div>
    )
  }

  if (error || !contact) {
    return (
      <div className="px-6 py-5">
        <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-700">← Contacts</button>
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error ?? 'Contact not found'}</div>
      </div>
    )
  }

  const ef = editForm as Partial<ContactDetail>
  const hasAddress = hasAnyAddress(contact)
  const gmailSearchUrl = buildGmailSearchUrl([contact.email])

  return (
    <div className="px-6 py-5">
      <button onClick={onClose} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-3">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={modal ? 'M6 18L18 6M6 6l12 12' : 'M15 19l-7-7 7-7'} /></svg>
        {modal ? 'Close' : 'Contacts'}
      </button>

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-3">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center text-base font-bold text-purple-700 flex-shrink-0">
            {contact.first_name[0]}{contact.last_name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900">{contact.first_name} {contact.last_name}</h1>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${TYPE_COLORS[contact.type_of_contact] ?? TYPE_COLORS.Other}`}>
                {contact.type_of_contact}
              </span>
            </div>
            <div className="flex items-center gap-4 mt-1 flex-wrap">
              {contact.title && <span className="text-xs text-slate-500">{contact.title}</span>}
              {contact.email && (
                <a href={`mailto:${contact.email}`} className="text-xs text-purple-700 hover:underline">{contact.email}</a>
              )}
              {contact.phone && <span className="text-xs text-slate-500">{contact.phone}</span>}
              {contact.customer && (
                <Link href={`/sales/customers/${contact.customer.id}`} className="text-xs text-purple-700 hover:underline">{contact.customer.name}</Link>
              )}
              {contact.vendor && (
                <Link href={`/sales/suppliers/${contact.vendor.id}`} className="text-xs text-purple-700 hover:underline">{contact.vendor.name}</Link>
              )}
            </div>
          </div>
          <CrmDetailActions
            onCreateTask={() => setCreateTaskOpen(true)}
            externalAction={{
              label: 'View in Gmail',
              href: gmailSearchUrl,
              title: `Search Gmail for messages with ${contact.first_name} ${contact.last_name}`,
              disabledTitle: 'Add an email address to this contact to search Gmail.',
            }}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-3">
        {(['details', 'related', 'activity'] as const).map((tab) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm capitalize transition-colors border-b-2 -mb-px ${
              activeTab === tab ? 'font-bold text-purple-700 border-purple-700' : 'font-medium text-slate-500 border-transparent hover:text-slate-700'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      {/* ── Details Tab ── */}
      {activeTab === 'details' && (
        <div className="grid grid-cols-3 gap-4 items-start">
          {/* Main column */}
          <div className="col-span-2 space-y-3">
            <div className="bg-white border border-slate-200 rounded-2xl">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
                <h2 className="text-sm font-semibold text-slate-700">Name &amp; Contact Details</h2>
                {!editing ? (
                  <div className="flex gap-2">
                    {viewer?.is_admin && (
                      <button onClick={handleDeleteContact} className="px-3 py-1 text-xs font-semibold border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition-colors">Delete</button>
                    )}
                    <button onClick={startEdit} className="px-3 py-1 text-xs font-semibold border border-slate-300 text-slate-600 rounded-lg hover:bg-white transition-colors">Edit</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={saveEdit} disabled={saving} className="px-3 py-1 text-xs font-semibold bg-purple-700 text-white rounded-lg hover:bg-purple-800 disabled:opacity-60 transition-colors">{saving ? 'Saving…' : 'Save'}</button>
                    <button onClick={cancelEdit} className="px-3 py-1 text-xs font-semibold border border-slate-300 text-slate-600 rounded-lg hover:bg-white transition-colors">Cancel</button>
                  </div>
                )}
              </div>

              {/* Basic contact fields */}
              <div className="px-5 py-4 grid grid-cols-3 gap-3">
                {editing ? (
                  <>
                    <FI label="First Name" name="first_name" value={(ef.first_name as string) ?? ''} onChange={handleEditChange} />
                    <FI label="Last Name" name="last_name" value={(ef.last_name as string) ?? ''} onChange={handleEditChange} />
                    <FI label="Title / Role" name="title" value={(ef.title as string) ?? ''} onChange={handleEditChange} />
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Type of Contact</label>
                      <select value={(ef.type_of_contact as string) ?? 'Customer'} onChange={(e) => handleEditChange('type_of_contact', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                        <option>Customer</option><option value="Vendor">Supplier</option><option>Prospect</option><option>Partner</option><option>Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Department</label>
                      <select value={(ef.department as string) ?? ''} onChange={(e) => handleEditChange('department', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                        <option value="">— None —</option>
                        <option>Accounting</option>
                        <option>C-Suite</option>
                        <option>Customer Service</option>
                        <option>Finance</option>
                        <option>HR</option>
                        <option>IT</option>
                        <option>Legal</option>
                        <option>Management</option>
                        <option>Marketing</option>
                        <option>Operations</option>
                        <option>Purchasing</option>
                        <option>Sales</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <FI label="Primary Email" name="email" value={(ef.email as string) ?? ''} onChange={handleEditChange} type="email" />
                    <FI label="Industry" name="industry" value={(ef.industry as string) ?? ''} onChange={handleEditChange} />
                    <FI label="Phone (Main)" name="phone" value={(ef.phone as string) ?? ''} onChange={handleEditChange} type="tel" />
                    <FI label="Mobile Phone" name="mobile_phone" value={(ef.mobile_phone as string) ?? ''} onChange={handleEditChange} type="tel" />
                    <FI label="Home Phone" name="home_phone" value={(ef.home_phone as string) ?? ''} onChange={handleEditChange} type="tel" />
                    <FI label="Other Phone" name="other_phone" value={(ef.other_phone as string) ?? ''} onChange={handleEditChange} type="tel" />
                    <div className="col-span-3">
                      <FI label="LinkedIn" name="linkedin" value={(ef.linkedin as string) ?? ''} onChange={handleEditChange} type="url" />
                    </div>
                  </>
                ) : (
                  <>
                    <Field label="Title / Role" value={contact.title} />
                    <Field label="Type of Contact" value={contact.type_of_contact} />
                    {contact.vendor_id && <Field label="Sales Rep Type" value={contact.rep_type === 'inside' ? 'Inside sales rep' : contact.rep_type === 'outside' ? 'Outside sales rep' : null} />}
                    <Field label="Department" value={contact.department} />
                    <Field label="Industry" value={contact.industry} />
                    <Field label="Primary Email" value={contact.email} email />
                    <Field label="Phone (Main)" value={contact.phone} />
                    <Field label="Mobile Phone" value={contact.mobile_phone} />
                    <Field label="Home Phone" value={contact.home_phone} />
                    <Field label="Other Phone" value={contact.other_phone} />
                    <Field label="LinkedIn" value={contact.linkedin} link />
                  </>
                )}
              </div>

              {/* Addresses */}
              {(editing || hasAddress || !!contact.crm_notes?.length) && (
                <div className="border-t border-slate-100">
                  <div className={`grid divide-x divide-slate-100 ${!editing && hasAddress && contact.crm_notes?.length ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {(editing || hasAddress) && (<>
                    {/* Mailing */}
                    <div>
                      <div className="px-5 h-11 bg-slate-50 border-b border-slate-100 flex items-center gap-2">
                        <div className="w-0.5 h-3.5 bg-purple-300 rounded-full" />
                        <h3 className="whitespace-nowrap text-xs font-semibold text-slate-600 uppercase tracking-wide">{addressHeading(editing ? ef.mailing_address_type : contact.mailing_address_type, 'Mailing Address')}</h3>
                        {editing && (
                          <div className="ml-auto flex items-center gap-3">
                            <PlacesAddressAutocomplete initialQuery={contact.customer?.name ?? contact.vendor?.name ?? `${contact.first_name} ${contact.last_name}`} onAddressSelect={(address) => applyAddressToEdit('mailing', address)} />
                          </div>
                        )}
                      </div>
                      <div className="px-5 py-4">
                        {editing ? (
                          <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2">
                              <div className="flex items-baseline justify-between gap-2 mb-0.5">
                                <label htmlFor="mailing_address_type" className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Address Type</label>
                                <button type="button" onClick={() => copyEditAddress('other', 'mailing')} className="text-xs font-medium text-purple-700 hover:underline whitespace-nowrap">Copy other address</button>
                              </div>
                              <select id="mailing_address_type" value={(ef.mailing_address_type as string) ?? ''} onChange={(e) => handleEditChange('mailing_address_type', e.target.value)}
                                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                                <option value="">— Not set —</option>
                                {Object.entries(ADDRESS_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                              </select>
                            </div>
                            <div className="col-span-2"><FI label="Address 1" name="mailing_address1" value={(ef.mailing_address1 as string) ?? ''} onChange={handleEditChange} /></div>
                            <div className="col-span-2"><FI label="Address 2" name="mailing_address2" value={(ef.mailing_address2 as string) ?? ''} onChange={handleEditChange} /></div>
                            <FI label="City" name="mailing_city" value={(ef.mailing_city as string) ?? ''} onChange={handleEditChange} />
                            <FI label="State" name="mailing_state" value={(ef.mailing_state as string) ?? ''} onChange={handleEditChange} />
                            <FI label="ZIP" name="mailing_zip" value={(ef.mailing_zip as string) ?? ''} onChange={handleEditChange} />
                            <div className="col-span-2"><FI label="Country" name="mailing_country" value={(ef.mailing_country as string) ?? ''} onChange={handleEditChange} /></div>
                          </div>
                        ) : (
                          <div className="text-sm text-slate-800 leading-snug">
                            {contact.mailing_address1 && <div>{contact.mailing_address1}</div>}
                            {contact.mailing_address2 && <div>{contact.mailing_address2}</div>}
                            {(contact.mailing_city || contact.mailing_state || contact.mailing_zip) && (
                              <div>
                                {[contact.mailing_city, contact.mailing_state].filter(Boolean).join(', ')}
                                {contact.mailing_zip ? ` ${contact.mailing_zip}` : ''}
                              </div>
                            )}
                            {contact.mailing_country && <div>{contact.mailing_country}</div>}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Other */}
                    <div>
                      <div className="px-5 h-11 bg-slate-50 border-b border-slate-100 flex items-center gap-2">
                        <div className="w-0.5 h-3.5 bg-purple-300 rounded-full" />
                        <h3 className="whitespace-nowrap text-xs font-semibold text-slate-600 uppercase tracking-wide">{addressHeading(editing ? ef.other_address_type : contact.other_address_type, 'Other Address')}</h3>
                        {editing && (
                          <div className="ml-auto flex items-center gap-3">
                            <PlacesAddressAutocomplete initialQuery={contact.customer?.name ?? contact.vendor?.name ?? `${contact.first_name} ${contact.last_name}`} onAddressSelect={(address) => applyAddressToEdit('other', address)} />
                          </div>
                        )}
                      </div>
                      <div className="px-5 py-4">
                        {editing ? (
                          <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2">
                              <div className="flex items-baseline justify-between gap-2 mb-0.5">
                                <label htmlFor="other_address_type" className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Address Type</label>
                                <button type="button" onClick={() => copyEditAddress('mailing', 'other')} className="text-xs font-medium text-purple-700 hover:underline whitespace-nowrap">Copy other address</button>
                              </div>
                              <select id="other_address_type" value={(ef.other_address_type as string) ?? ''} onChange={(e) => handleEditChange('other_address_type', e.target.value)}
                                className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                                <option value="">— Not set —</option>
                                {Object.entries(ADDRESS_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                              </select>
                            </div>
                            <div className="col-span-2"><FI label="Address 1" name="other_address1" value={(ef.other_address1 as string) ?? ''} onChange={handleEditChange} /></div>
                            <div className="col-span-2"><FI label="Address 2" name="other_address2" value={(ef.other_address2 as string) ?? ''} onChange={handleEditChange} /></div>
                            <FI label="City" name="other_city" value={(ef.other_city as string) ?? ''} onChange={handleEditChange} />
                            <FI label="State" name="other_state" value={(ef.other_state as string) ?? ''} onChange={handleEditChange} />
                            <FI label="ZIP" name="other_zip" value={(ef.other_zip as string) ?? ''} onChange={handleEditChange} />
                            <div className="col-span-2"><FI label="Country" name="other_country" value={(ef.other_country as string) ?? ''} onChange={handleEditChange} /></div>
                          </div>
                        ) : (
                          <div className="text-sm text-slate-800 leading-snug">
                            {contact.other_address1 && <div>{contact.other_address1}</div>}
                            {contact.other_address2 && <div>{contact.other_address2}</div>}
                            {(contact.other_city || contact.other_state || contact.other_zip) && (
                              <div>
                                {[contact.other_city, contact.other_state].filter(Boolean).join(', ')}
                                {contact.other_zip ? ` ${contact.other_zip}` : ''}
                              </div>
                            )}
                            {contact.other_country && <div>{contact.other_country}</div>}
                          </div>
                        )}
                      </div>
                    </div>
                    </>)}
                    {!!contact.crm_notes?.length && (
                      <div className={`p-3 min-w-0 ${editing || !hasAddress ? 'col-span-full' : ''}`}>
                        <CrmNotesList notes={contact.crm_notes} />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Arcon Program Data */}
              <div className="border-t border-slate-100">
                <div className="px-5 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-2">
                  <div className="w-0.5 h-3.5 bg-purple-300 rounded-full" />
                  <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Arcon Program Data</h3>
                </div>
                <div className="px-5 py-4 grid grid-cols-2 gap-3">
                  {editing ? (
                    <>
                      <div className="col-span-2">
                        <FI label="Products Purchased" name="products_purchased" value={(ef.products_purchased as string) ?? ''} onChange={handleEditChange} />
                      </div>
                      <FI label="Organization Website" name="organization_website" value={(ef.organization_website as string) ?? ''} onChange={handleEditChange} type="url" />
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Arcon Salesperson</label>
                        <select value={(ef.arcon_salesperson as string) ?? ''} onChange={(e) => handleEditChange('arcon_salesperson', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                          <option value="">— None —</option>
                          {crmUsers.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Contact Owner</label>
                        <select value={(ef.contact_owner as string) ?? ''} onChange={(e) => handleEditChange('contact_owner', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                          <option value="">— None —</option>
                          {crmUsers.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
                        </select>
                      </div>
                      <EntitySearchPicker
                        label="Link to Customer"
                        apiPath="/api/marketing/customers"
                        resultsKey="customers"
                        value={(ef.customer_id as string) || null}
                        displayName={editCustomerName}
                        onSelect={(id, name) => { handleEditChange('customer_id', id ?? ''); setEditCustomerName(name) }}
                        placeholder="Search customers…"
                      />
                      <EntitySearchPicker
                        label="Link to Supplier"
                        apiPath="/api/marketing/vendors"
                        resultsKey="vendors"
                        value={(ef.vendor_id as string) || null}
                        displayName={editVendorName}
                        onSelect={(id, name) => { handleEditChange('vendor_id', id ?? ''); setEditVendorName(name) }}
                        placeholder="Search suppliers…"
                      />
                      {ef.vendor_id && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Sales Rep Type</label>
                          <select value={(ef.rep_type as string) ?? ''} onChange={(e) => handleEditChange('rep_type', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                            <option value="">— None —</option>
                            <option value="outside">Outside sales rep</option>
                            <option value="inside">Inside sales rep</option>
                          </select>
                        </div>
                      )}
                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5">Description</label>
                        <textarea rows={3} value={(ef.description as string) ?? ''} onChange={(e) => handleEditChange('description', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 resize-none" />
                      </div>
                    </>
                  ) : (
                    <>
                      {contact.products_purchased && (
                        <div className="col-span-2"><Field label="Products Purchased" value={contact.products_purchased} /></div>
                      )}
                      <Field label="Organization Website" value={contact.organization_website} link />
                      {contact.description && (
                        <div className="col-span-2"><Field label="Description" value={contact.description} /></div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Meta */}
              <div className="border-t border-slate-100 px-5 py-3 bg-slate-50 flex gap-6 text-xs text-slate-400">
                <span>Created {new Date(contact.created_at).toLocaleDateString()}</span>
                <span>Updated {new Date(contact.updated_at).toLocaleDateString()}</span>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-3">
            {/* Tags card */}
            <div className="bg-white border border-slate-200 rounded-2xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
                <div className="flex items-center gap-2">
                  <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                  </svg>
                  <h2 className="text-sm font-semibold text-slate-700">Tags</h2>
                </div>
                {tagSaving && <span className="text-xs text-slate-400">Saving…</span>}
              </div>
              <div className="p-3">
                <TagPicker value={tagIds} onChange={handleTagsChange} placeholder="Add tags…" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Related Tab ── */}
      {activeTab === 'related' && (
        <div className="grid gap-4 md:grid-cols-3 items-start">
          {/* Opportunities tied to this contact or their company */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50">
              <h2 className="text-sm font-semibold text-slate-700">Opportunities ({contact.opportunities.length})</h2>
            </div>
            {contact.opportunities.length === 0 ? (
              <div className="px-5 py-5 text-sm text-slate-400 text-center">No opportunities for this contact or their company.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {contact.opportunities.map((o) => (
                  <div key={o.id} onClick={() => router.push(`/sales/opportunities?open=${o.id}`)}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 cursor-pointer transition-colors">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-800 truncate">{o.name}</div>
                      <div className="text-xs text-slate-400">
                        {o.contact_id === contact.id ? 'This contact' : 'Company'} · {o.pipeline_stage ?? 'No stage'}
                      </div>
                    </div>
                    {o.value != null && <span className="text-sm font-semibold text-slate-700">${o.value.toLocaleString()}</span>}
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize ${opportunityStatusBadge(o.status)}`}>{o.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Linked Organizations */}
          <div className="bg-white border border-slate-200 rounded-2xl">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
              <h2 className="text-sm font-semibold text-slate-700">Organizations</h2>
            </div>
            <div className="p-5">
              {!contact.customer && !contact.vendor ? (
                <div className="text-sm text-slate-400">No organization linked. This is a standalone contact.</div>
              ) : (
                <div className="space-y-3">
                  {contact.customer && (
                    <div onClick={() => router.push(`/sales/customers/${contact.customer!.id}`)}
                      className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors">
                      <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center text-xs font-bold text-blue-700 flex-shrink-0">C</div>
                      <div>
                        <div className="text-sm font-medium text-slate-800">{contact.customer.name}</div>
                        <div className="text-xs text-slate-400">Customer</div>
                      </div>
                    </div>
                  )}
                  {contact.vendor && (
                    <div onClick={() => router.push(`/sales/suppliers/${contact.vendor!.id}`)}
                      className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors">
                      <div className="w-8 h-8 bg-orange-100 rounded-lg flex items-center justify-center text-xs font-bold text-orange-700 flex-shrink-0">V</div>
                      <div>
                        <div className="text-sm font-medium text-slate-800">{contact.vendor.name}</div>
                        <div className="text-xs text-slate-400">Supplier</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Files */}
          <div className="bg-white border border-slate-200 rounded-2xl">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
              <h2 className="text-sm font-semibold text-slate-700">Files ({contact.files.length})</h2>
            </div>
            {contact.files.length === 0
              ? <div className="px-5 py-6 text-sm text-slate-400 text-center">No files attached.</div>
              : <div className="divide-y divide-slate-100">
                  {contact.files.map((f) => (
                    <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                      <svg className="w-4 h-4 text-slate-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      <span className="text-sm text-purple-700 hover:underline">{f.label}</span>
                    </a>
                  ))}
                </div>
            }
          </div>

          {/* Tasks */}
          <div className="bg-white border border-slate-200 rounded-2xl">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
              <h2 className="text-sm font-semibold text-slate-700">Open Tasks ({contact.tasks.length})</h2>
              <button onClick={() => setCreateTaskOpen(true)} className="text-xs font-semibold text-purple-700 hover:text-purple-900">+ Add Task</button>
            </div>
            {contact.tasks.length === 0
              ? <div className="px-5 py-6 text-sm text-slate-400 text-center">No open tasks linked to this contact.</div>
              : <div className="divide-y divide-slate-100">
                  {contact.tasks.map((t) => (
                    <div key={t.id} onClick={() => router.push(`/tasks/${t.id}`)}
                      className="flex items-center gap-2 flex-wrap px-5 py-3 hover:bg-slate-50 cursor-pointer transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-800 truncate">{t.title}</div>
                        {t.category && <div className="text-xs text-slate-400">{t.category}</div>}
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium whitespace-nowrap">
                        {t.assigned_to_name ?? 'Unassigned'}
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${taskStatusBadge(t.status)}`}>
                        {t.status.replace(/_/g, ' ')}
                      </span>
                      {t.due_date && (
                        <span className={`text-xs whitespace-nowrap ${new Date(t.due_date) < new Date() ? 'text-red-500 font-medium' : 'text-slate-400'}`}>
                          {formatDate(t.due_date)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
            }
            <CompletedTasks
              tasks={contact.completed_tasks ?? []}
              total={contact.completed_tasks_total ?? 0}
              boardHref={`/sales/tasks?contact_id=${contact.id}`}
            />
          </div>
        </div>
      )}

      {/* ── Activity Tab ── */}
      {activeTab === 'activity' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-400">
          Task activity for this contact will appear here once the Tasks feature is complete.{' '}
          <button onClick={() => router.push(`/sales/tasks?contact_id=${contact.id}`)} className="text-purple-700 hover:underline">View tasks →</button>
        </div>
      )}
      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        linkedEntity={{ type: 'contact', id: contact.id, name: `${contact.first_name} ${contact.last_name}` }}
        onCreated={(task) => {
          setContact((current) => current
            ? {
                ...current,
                tasks: [
                  ...current.tasks,
                  {
                    id: task.id,
                    title: task.title,
                    status: task.status,
                    priority: task.priority,
                    due_date: task.due_date,
                    category: task.category,
                    assigned_to: task.assigned_to,
                    assigned_to_name: task.assigned_user?.display_name ?? null,
                  },
                ],
              }
            : current)
          setTaskCreatedToastOpen(true)
        }}
      />
      <TaskCreatedToast
        show={taskCreatedToastOpen}
        onClose={() => setTaskCreatedToastOpen(false)}
      />
    </div>
  )
}
