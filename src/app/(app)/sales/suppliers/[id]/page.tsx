'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import TagPicker from '@/components/crm/TagPicker'
import { CreateTaskModal } from '@/components/crm/CreateTaskModal'
import { CrmDetailActions } from '@/components/crm/CrmDetailActions'
import { PlacesCompanyAutocomplete } from '@/components/crm/PlacesCompanyAutocomplete'
import { PlacesAddressAutocomplete } from '@/components/crm/PlacesAddressAutocomplete'
import { TaskCreatedToast } from '@/components/crm/TaskCreatedToast'
import { AttachFileModal } from '@/components/crm/AttachFileModal'
import { SupplierTaxForms } from '@/components/crm/SupplierTaxForms'
import { SupplierReps } from '@/components/crm/SupplierReps'
import { AddRepModal } from '@/components/crm/AddRepModal'
import { Toggle } from '@/components/ui'
import { useCrmTags } from '@/hooks'
import { formatPhoneInput } from '@/lib/phone'
import { formatDate } from '@/lib/format'
import { buildSupplierAturianPayload, sendAturianTransferPayload } from '@/lib/aturian-transfer'
import { isShowcaseTag, normalizeWebsite, PRODUCT_OFFERINGS, SUPPLIER_PHONE_FIELDS, validateSupplier } from '@/lib/crm/suppliers'
import type { PlacesAddress, PlacesDetails } from '@/lib/google-places'
import type { CrmContact, CrmFile, CrmRepType, CrmVendor } from '@/types'

type TagOption = { id: string; name: string; color: string }

type VendorDetail = Omit<CrmVendor, 'tags'> & {
  tags: TagOption[]
  contacts: CrmContact[]
  files: Pick<CrmFile, 'id' | 'label' | 'url' | 'created_at'>[]
  created_by_user: { display_name: string } | null
}

type Form = Record<string, any>

const inputCls = 'w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white'
const labelCls = 'block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-0.5'
const ADDRESS_PARTS = ['address1', 'address2', 'city', 'state', 'zip', 'country'] as const

// Every column this screen edits. Hidden columns are never sent, so their data is left alone.
const FIELDS = [
  'name', 'asi_number', 'website', 'arcon_account_number', 'phone',
  ...ADDRESS_PARTS.map((p) => `billing_${p}`), ...ADDRESS_PARTS.map((p) => `shipping_${p}`),
  'premier_group_member', 'preferred_supplier', 'special_pricing', 'special_pricing_notes',
  'product_offerings', 'product_offerings_other', 'arcon_username', 'arcon_password',
  'customer_service_email', 'orders_email', 'artwork_email',
  'rush_orders_accepted', 'rush_order_email', 'rush_art_email', 'rush_order_cutoff',
  'samples_email', 'virtuals_email', 'spec_samples_available', 'spec_sample_parameters', 'notes',
]

function toForm(vendor?: VendorDetail): Form {
  const form: Form = Object.fromEntries(FIELDS.map((f) => [f, (vendor as Form | undefined)?.[f] ?? '']))
  for (const f of ['premier_group_member', 'preferred_supplier', 'special_pricing']) form[f] = !!form[f]
  form.product_offerings = vendor?.product_offerings ?? []
  return form
}

function toPayload(form: Form): Form {
  const payload: Form = Object.fromEntries(
    // Passwords keep their spaces exactly as typed.
    Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? (k === 'arcon_password' ? v : v.trim()) || null : v]),
  )
  payload.website = normalizeWebsite(form.website) || null
  return payload
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Copy to clipboard"
      className="ml-1.5 inline-flex items-center text-slate-400 hover:text-purple-600 transition-colors"
    >
      {copied ? (
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-green-500" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
          <path d="M8 3a1 1 0 011-1h2a1 1 0 110 2H9a1 1 0 01-1-1z" />
          <path d="M6 3a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2V5a2 2 0 00-2-2 3 3 0 01-3 3H9a3 3 0 01-3-3z" />
        </svg>
      )}
    </button>
  )
}

function VendorRelationsSignupLinkModal({ url, onClose }: { url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">Vendor Relations Signup Link</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <p className="text-sm text-slate-600">Copy this link and paste it into your email to the vendor.</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
              className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-slate-50 text-slate-700"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Close</button>
        </div>
      </div>
    </div>
  )
}

function Card({ title, children, action, className = '', cols = 'sm:grid-cols-2' }: { title: string; children: React.ReactNode; action?: React.ReactNode; className?: string; cols?: string }) {
  return (
    <section className={`bg-white border border-slate-200 rounded-2xl ${className}`}>
      <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-100 rounded-t-2xl">
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        {action}
      </div>
      <div className={`px-5 py-4 grid grid-cols-1 ${cols} gap-3 content-start`}>{children}</div>
    </section>
  )
}

export default function SupplierDetailPage() {
  const router = useRouter()
  const { id } = useParams<{ id: string }>()
  const isNew = id === 'new'
  const { data: allTags } = useCrmTags()
  // Memoized: TagPicker resyncs whenever this array's identity changes.
  const showcaseTags = useMemo(() => (allTags ?? []).filter(isShowcaseTag), [allTags])

  const [vendor, setVendor] = useState<VendorDetail | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'details' | 'documents'>('details')
  const [editing, setEditing] = useState(isNew)
  const [form, setForm] = useState<Form>(() => toForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const [taskCreatedToastOpen, setTaskCreatedToastOpen] = useState(false)
  const [signupLinkOpen, setSignupLinkOpen] = useState(false)
  const [aturianAssistSent, setAturianAssistSent] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [addingRep, setAddingRep] = useState(false)

  useEffect(() => {
    if (isNew) return
    fetch(`/api/marketing/vendors/${id}`)
      .then((r) => r.json())
      .then((data) => { if (data.error) setError(data.error); else setVendor(data) })
      .catch(() => setError('Failed to load supplier'))
      .finally(() => setLoading(false))
  }, [id, isNew])

  function set(field: string, value: unknown) {
    const isPhone = (SUPPLIER_PHONE_FIELDS as readonly string[]).includes(field)
    setForm((prev) => ({ ...prev, [field]: isPhone ? formatPhoneInput(value as string) : value }))
  }

  function startEdit() { if (vendor) { setForm(toForm(vendor)); setFormError(null); setEditing(true) } }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    const problem = validateSupplier(form, vendor ? toForm(vendor) : {})
    if (problem) { setFormError(problem); return }
    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch(isNew ? '/api/marketing/vendors' : `/api/marketing/vendors/${id}`, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPayload(form)),
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error ?? 'Save failed'); return }
      if (isNew) { router.push(`/sales/suppliers/${data.id}`); return }
      setVendor((prev) => prev ? { ...prev, ...data, tags: prev.tags } : prev)
      setEditing(false)
    } finally { setSaving(false) }
  }

  async function deleteSupplier() {
    if (!vendor || !confirm(`Delete ${vendor.name}? It will be removed from the supplier list.`)) return
    const res = await fetch(`/api/marketing/vendors/${vendor.id}`, { method: 'DELETE' })
    if (!res.ok) { alert('Delete failed'); return }
    router.push('/sales/suppliers')
  }

  async function saveShowcaseTags(ids: string[]) {
    if (!vendor) return
    const others = vendor.tags.filter((t) => !isShowcaseTag(t))
    const picked = showcaseTags.filter((t) => ids.includes(t.id))
    const res = await fetch(`/api/marketing/vendors/${vendor.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [...others.map((t) => t.id), ...ids] }),
    })
    if (!res.ok) { alert('Could not save the showcase tag'); return }
    setVendor({ ...vendor, tags: [...others, ...picked] })
  }

  async function setRepType(contactId: string, rep_type: CrmRepType | null) {
    const res = await fetch(`/api/marketing/contacts/${contactId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rep_type }),
    })
    if (!res.ok) { alert('Could not change the rep type'); return }
    setVendor((prev) => prev ? { ...prev, contacts: prev.contacts.map((c) => c.id === contactId ? { ...c, rep_type } : c) } : prev)
  }

  async function deleteFile(fileId: string) {
    if (!vendor || !confirm('Remove this file?')) return
    const res = await fetch(`/api/marketing/vendors/${vendor.id}/files/${fileId}`, { method: 'DELETE' })
    if (!res.ok) { alert('Only the person who uploaded this file, or an admin, can remove it'); return }
    setVendor((prev) => prev ? { ...prev, files: prev.files.filter((f) => f.id !== fileId) } : prev)
  }

  function applyPlace(place: PlacesDetails) {
    setForm((prev) => ({
      ...prev,
      name: place.name ?? prev.name,
      phone: place.phone ? formatPhoneInput(place.phone) : prev.phone,
      website: place.website ?? prev.website,
      ...Object.fromEntries(ADDRESS_PARTS.map((p) => {
        const value = p === 'zip' ? place.address.postalCode : (place.address as Form)[p]
        return [`billing_${p}`, value ?? prev[`billing_${p}`]]
      })),
    }))
  }

  function applyAddress(prefix: 'billing' | 'shipping', address: PlacesAddress) {
    for (const p of ADDRESS_PARTS) set(`${prefix}_${p}`, (p === 'zip' ? address.postalCode : (address as Form)[p]) ?? '')
  }

  if (loading) {
    return <div className="px-6 py-5 animate-pulse space-y-3"><div className="h-24 bg-slate-100 rounded-2xl" /><div className="h-64 bg-slate-100 rounded-2xl" /></div>
  }

  if (error || (!isNew && !vendor)) {
    return (
      <div className="px-6 py-5">
        <Link href="/sales/suppliers" className="text-sm text-slate-500 hover:text-slate-700">← Suppliers</Link>
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error ?? 'Supplier not found'}</div>
      </div>
    )
  }

  const current: Form = editing ? form : (vendor as unknown as Form)

  // Called as functions, not rendered as components, so inputs keep focus while typing.
  function field(name: string, label: string, opts: { type?: string; textarea?: boolean; wide?: boolean; copy?: boolean; required?: boolean } = {}) {
    const value = (current[name] ?? '') as string
    const wide = opts.wide ? 'sm:col-span-2' : ''
    if (editing) {
      const props = { value, required: opts.required, className: inputCls, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(name, e.target.value) }
      return (
        <label className={wide} key={name}>
          <span className={labelCls}>{label}{opts.required && <span className="text-red-500"> *</span>}</span>
          {opts.textarea ? <textarea rows={3} {...props} /> : <input type={opts.type ?? 'text'} {...props} />}
        </label>
      )
    }
    const href = !value ? null : opts.type === 'email' ? `mailto:${value}` : name === 'website' ? normalizeWebsite(value) : null
    return (
      <div className={`min-w-0 ${wide}`} key={name}>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">{label}</div>
        <div className="text-sm text-slate-800 flex items-center break-words [overflow-wrap:anywhere]">
          {!value ? <span className="text-slate-400">—</span>
            : href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline break-all">{value}</a>
              : <span className="whitespace-pre-wrap">{value}</span>}
          {opts.copy && value && <CopyButton value={value} />}
        </div>
      </div>
    )
  }

  function toggle(name: string, label: string) {
    return <Toggle key={name} label={label} checked={!!current[name]} disabled={!editing} onChange={(on) => set(name, on)} />
  }

  function yesNo(name: string, label: string) {
    const value = current[name]
    return (
      <label key={name}>
        <span className={labelCls}>{label}</span>
        {editing ? (
          <select value={value === true ? 'yes' : value === false ? 'no' : ''} onChange={(e) => set(name, e.target.value === '' ? '' : e.target.value === 'yes')} className={inputCls + ' max-w-[12rem]'}>
            <option value="">—</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        ) : (
          <span className={`inline-block text-sm ${value === true ? 'px-2.5 rounded-full bg-green-50 text-green-700 font-semibold' : 'text-slate-800'}`}>{value === true ? 'Yes' : value === false ? 'No' : '—'}</span>
        )}
      </label>
    )
  }

  function address(prefix: 'billing' | 'shipping', title: string) {
    return (
      <Card
        title={title}
        cols={editing ? 'sm:grid-cols-2' : ''}
        className={editing ? 'lg:col-span-2' : ''}
        action={editing && (
          <div className="flex items-center gap-3">
            {prefix === 'shipping' && (
              <button type="button" onClick={() => ADDRESS_PARTS.forEach((p) => set(`shipping_${p}`, form[`billing_${p}`]))} className="text-xs font-semibold text-purple-700 hover:text-purple-900">Same as corporate</button>
            )}
            <PlacesAddressAutocomplete initialQuery={form.name} onAddressSelect={(a) => applyAddress(prefix, a)} />
          </div>
        )}
      >
        {editing ? (
          <>
            {field(`${prefix}_address1`, 'Address 1', { wide: true })}
            {field(`${prefix}_address2`, 'Address 2', { wide: true })}
            {field(`${prefix}_city`, 'City')}
            {field(`${prefix}_state`, 'State')}
            {field(`${prefix}_zip`, 'ZIP')}
            {field(`${prefix}_country`, 'Country')}
          </>
        ) : (
          <div className="text-sm text-slate-800">
            {[
              current[`${prefix}_address1`],
              current[`${prefix}_address2`],
              [[current[`${prefix}_city`], current[`${prefix}_state`]].filter(Boolean).join(', '), current[`${prefix}_zip`]].filter(Boolean).join(' '),
              current[`${prefix}_country`],
            ].filter(Boolean).map((line, i) => <div key={i}>{line}</div>)}
            {!ADDRESS_PARTS.some((p) => current[`${prefix}_${p}`]) && <span className="text-slate-400">—</span>}
          </div>
        )}
      </Card>
    )
  }

  const offerings: string[] = current.product_offerings ?? []
  const badges = vendor ? [
    vendor.premier_group_member && 'Premier Group',
    vendor.preferred_supplier && 'Preferred Supplier',
    vendor.special_pricing && 'Special Pricing',
  ].filter(Boolean) as string[] : []

  const signupContact = vendor ? [...vendor.contacts].sort((a, b) => a.created_at.localeCompare(b.created_at))[0] : undefined
  const signupUrl = vendor && signupContact?.email && typeof window !== 'undefined'
    ? `${window.location.origin}/order/vendor-relations/${vendor.id}`
    : undefined

  async function sendToAturianAssist() {
    if (!vendor) return
    await sendAturianTransferPayload(buildSupplierAturianPayload(vendor))
    setAturianAssistSent(true)
    window.setTimeout(() => setAturianAssistSent(false), 3500)
  }

  const details = (
    <form onSubmit={save} noValidate className="space-y-3">
      {formError && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{formError}</div>}

      <section className="bg-white border border-slate-200 rounded-2xl">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 rounded-t-2xl"><h2 className="text-sm font-semibold text-slate-700">Organization Info</h2></div>
        <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-3">
          <div className="space-y-3 min-w-0">
            {isNew ? (
              <PlacesCompanyAutocomplete value={form.name} onChange={(v) => set('name', v)} onPlaceSelect={applyPlace} inputClassName={inputCls} labelClassName={labelCls} required />
            ) : <div>{field('name', 'Supplier Name', { required: true })}</div>}
            <div>{field('arcon_account_number', 'Arcon Account #', { copy: true })}</div>
            <div>{field('website', 'Website', { required: true })}</div>
          </div>
          <div className="space-y-3 min-w-0">
            <div>{field('asi_number', 'Supplier ASI #')}</div>
            <div>{field('phone', 'Phone', { type: 'tel' })}</div>
          </div>
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {toggle('premier_group_member', 'Premier Group')}
              {toggle('preferred_supplier', 'Preferred Supplier')}
              {toggle('special_pricing', 'Special Pricing')}
            </div>
            {current.special_pricing && <div>{field('special_pricing_notes', 'Special pricing details (e.g. EQP, free set ups)', { textarea: true })}</div>}
            {!editing && (
              <>
                <div>
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">Product Offerings</div>
                  <div className="text-sm text-slate-800">{offerings.length ? offerings.join(', ') : <span className="text-slate-400">—</span>}</div>
                </div>
                <div>{field('product_offerings_other', 'Other')}</div>
              </>
            )}
          </div>
          {editing && (
            <fieldset className="md:col-span-3 border-t border-slate-100 pt-3">
              <legend className={labelCls}>Product Offerings</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 mb-3">
                {PRODUCT_OFFERINGS.map((option) => (
                  <Toggle
                    key={option}
                    label={option}
                    checked={offerings.includes(option)}
                    onChange={(on) => set('product_offerings', on ? [...offerings, option] : offerings.filter((o) => o !== option))}
                  />
                ))}
              </div>
              {field('product_offerings_other', 'Other')}
            </fieldset>
          )}
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 rounded-b-2xl grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-2 items-center">
          <h3 className="text-sm font-semibold text-slate-700">Website Login</h3>
          <div className="min-w-0">{field('arcon_username', 'Username', { copy: true })}</div>
          <div className="min-w-0">{field('arcon_password', 'Password', { copy: true })}</div>
        </div>
      </section>

      {vendor ? (
        <SupplierReps contacts={vendor.contacts} onAdd={() => setAddingRep(true)} onTypeChange={setRepType} />
      ) : (
        <Card title="Contacts">
          <p className="sm:col-span-2 text-sm text-slate-500">Save the supplier first, then add its inside and outside sales reps.</p>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <Card title="Email Destinations">
          {field('customer_service_email', 'Customer Service', { type: 'email' })}
          {field('orders_email', 'Orders', { type: 'email' })}
          {field('artwork_email', 'Artwork', { type: 'email' })}
          {field('samples_email', 'Samples', { type: 'email' })}
          {field('virtuals_email', 'Virtuals', { type: 'email' })}
        </Card>

        <Card title="Rush Orders & Samples">
          {yesNo('rush_orders_accepted', 'Rush Orders Accepted')}
          {current.rush_orders_accepted === true && field('rush_art_email', 'Email for Rush Artwork', { type: 'email' })}
          {current.rush_orders_accepted === true && field('rush_order_email', 'Email for Rush Orders', { type: 'email' })}
          {yesNo('spec_samples_available', 'Spec Samples Available')}
          {current.rush_orders_accepted === true && field('rush_order_cutoff', 'Rush Parameters / Cut Offs', { textarea: true })}
          {current.spec_samples_available === true && field('spec_sample_parameters', 'Spec Sample Parameters (e.g. 20% of EQP)', { textarea: true })}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        {address('billing', 'Corporate Address')}
        {address('shipping', 'Ship To Address (if different)')}
        <Card title="Notes" cols="" className={editing ? 'lg:col-span-4' : 'lg:col-span-2'}>
          {editing ? field('notes', 'Notes', { textarea: true }) : <p className="text-sm text-slate-800 whitespace-pre-wrap [overflow-wrap:anywhere]">{vendor?.notes || '—'}</p>}
        </Card>
      </div>

      {editing && (
        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60">
            {saving ? 'Saving…' : isNew ? 'Create Supplier' : 'Save'}
          </button>
          <button type="button" onClick={() => isNew ? router.push('/sales/suppliers') : setEditing(false)} className="px-5 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-50">
            Cancel
          </button>
        </div>
      )}
    </form>
  )

  const back = <Link href="/sales/suppliers" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-3">← Suppliers</Link>

  if (!vendor) {
    return (
      <div className="w-full px-6 py-6">
        {back}
        <h1 className="text-xl font-bold text-slate-900 mb-2">New Supplier</h1>
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          <strong>Please Note:</strong> This form is not used to add a supplier to Aturian. To add a supplier to Aturian, please go to <Link href="/aturian/suppliers/new" className="font-semibold underline hover:text-amber-900">Aturian &gt; Add Supplier</Link>.
        </div>
        {details}
      </div>
    )
  }

  return (
    <div className="w-full px-6 py-5">
      {back}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-3 flex flex-wrap items-center gap-4">
        {vendor.logo_url && (
          <img src={vendor.logo_url} alt={`${vendor.name} logo`} className="h-10 w-auto max-w-[180px] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900">{vendor.name}</h1>
            {badges.map((b) => <span key={b} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">{b}</span>)}
            {vendor.tags.filter(isShowcaseTag).map((t) => (
              <span key={t.id} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: t.color }}>{t.name}</span>
            ))}
          </div>
          <div className="mt-1 text-xs text-slate-500">Information updated {formatDate(vendor.updated_at)}</div>
        </div>
        {!editing && <button onClick={startEdit} className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-lg">Edit</button>}
        <button onClick={deleteSupplier} className="px-3 py-1.5 border border-red-200 text-red-700 text-sm font-medium rounded-lg hover:bg-red-50">Delete</button>
        <button onClick={sendToAturianAssist} className="px-3 py-1.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50">Aturian Assist</button>
        <CrmDetailActions
          onCreateTask={() => setCreateTaskOpen(true)}
          extraAction={signupUrl ? { label: 'Email Vendor Relations Signup', onClick: () => setSignupLinkOpen(true) } : undefined}
        />
      </div>

      {aturianAssistSent && (
        <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-800">
          Sent to Aturian Assist. Open Aturian, then use the Chrome extension to fill the current page.
        </div>
      )}

      <div className="flex gap-5 border-b border-slate-200 mb-3">
        {(['details', 'documents'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`pb-2 text-sm capitalize border-b-2 ${tab === t ? 'font-bold text-purple-700 border-purple-700' : 'font-medium text-slate-500 border-transparent hover:text-slate-700'}`}>
            {t}{t === 'documents' && vendor.files.length > 0 ? ` (${vendor.files.length})` : ''}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-start">
        <div className="lg:col-span-3">
          {tab === 'details' ? details : (
            <Card title="Documents" action={<button onClick={() => setAttachOpen(true)} className="text-xs font-semibold text-purple-700 hover:text-purple-900">+ Upload document</button>}>
              {vendor.files.length === 0 && <p className="sm:col-span-2 text-sm text-slate-400">No documents yet. Upload a price list here.</p>}
              {vendor.files.map((f) => (
                <div key={f.id} className="sm:col-span-2 flex items-center justify-between gap-3 text-sm">
                  <a href={`/api/marketing/vendors/${vendor.id}/files/${f.id}`} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline">{f.label}</a>
                  <span className="flex items-center gap-3 text-xs text-slate-400">
                    {formatDate(f.created_at)}
                    <button onClick={() => deleteFile(f.id)} className="text-red-600 hover:underline">Remove</button>
                  </span>
                </div>
              ))}
            </Card>
          )}
        </div>

        <div className="space-y-3">
          <section className="bg-white border border-slate-200 rounded-2xl">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl"><h2 className="text-sm font-semibold text-slate-700">Showcase</h2></div>
            <div className="p-3">
              <TagPicker value={vendor.tags.filter(isShowcaseTag).map((t) => t.id)} onChange={saveShowcaseTags} allTags={showcaseTags} allowCreate={false} placeholder="Add showcase tag…" />
            </div>
          </section>
          <SupplierTaxForms vendor={vendor} />
          <section className="bg-white border border-slate-200 rounded-2xl">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 rounded-t-2xl"><h2 className="text-sm font-semibold text-slate-700">Metadata &amp; Audit</h2></div>
            <div className="px-4 py-3 text-xs text-slate-500">Created {formatDate(vendor.created_at)} by {vendor.created_by_user?.display_name ?? '—'}</div>
          </section>
        </div>
      </div>

      {signupLinkOpen && signupUrl && <VendorRelationsSignupLinkModal url={signupUrl} onClose={() => setSignupLinkOpen(false)} />}

      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        linkedEntity={{ type: 'vendor', id: vendor.id, name: vendor.name }}
        onCreated={() => setTaskCreatedToastOpen(true)}
      />
      <TaskCreatedToast
        show={taskCreatedToastOpen}
        onClose={() => setTaskCreatedToastOpen(false)}
      />

      {/* Outside the supplier form: forms cannot nest. */}
      {addingRep && (
        <AddRepModal
          vendorId={vendor.id}
          repType="outside"
          onClose={() => setAddingRep(false)}
          onCreated={(contact) => setVendor((prev) => prev ? { ...prev, contacts: [...prev.contacts, contact] } : prev)}
        />
      )}
      <AttachFileModal
        open={attachOpen}
        onClose={() => setAttachOpen(false)}
        uploadUrl={`/api/marketing/vendors/${vendor.id}/files`}
        uploadEndpoint="/api/marketing/upload?scope=supplier"
        onAttached={(file) => setVendor((prev) => prev ? { ...prev, files: [file, ...prev.files] } : prev)}
      />
    </div>
  )
}
