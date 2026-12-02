'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { DataTable, Modal, type DataTableColumn } from '@/components/ui'
import { CopyButton } from '@/components/ui/CopyButton'

const API = '/api/accounting/internal-vendors'
const FIELDS = [
  ['name', 'Vendor name'],
  ['website', 'Website'],
  ['account_number', 'Account number'],
  ['username', 'Username'],
  ['password', 'Password'],
  ['notes', 'Notes'],
] as const

type Form = Record<(typeof FIELDS)[number][0], string>
type Vendor = { id: string; name: string; website: string | null; account_number: string | null; updated_at: string; shared_count?: number }
type Person = { id: string; name: string; shared: boolean }

const EMPTY: Form = { name: '', website: '', account_number: '', username: '', password: '', notes: '' }
const input = 'w-full rounded-[10px] border border-transparent bg-slate-100 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100 read-only:cursor-default read-only:focus:ring-0'
const primary = 'iv-press rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50'
const quiet = 'iv-press rounded-full px-4 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-50 disabled:opacity-50'
const small = 'iv-press text-xs font-semibold text-brand-600 hover:underline disabled:opacity-50'
const card = 'rounded-2xl border border-slate-200/70 bg-white shadow-sm'

const centralTime = (value: string) => new Date(value).toLocaleString('en-US', {
  timeZone: 'America/Chicago',
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
})

const initials = (name: string) => name.split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase()

function Lock({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
      {initials(name)}
    </span>
  )
}

const COLUMNS: DataTableColumn<Vendor>[] = [
  { key: 'name', header: 'Vendor', sortValue: v => v.name, render: v => <span className="flex items-center gap-2 font-semibold text-slate-900"><Lock className="h-3.5 w-3.5 text-slate-400" />{v.name}</span> },
  { key: 'website', header: 'Website', sortValue: v => v.website, render: v => <span className="text-slate-600">{v.website ?? '—'}</span> },
  { key: 'account', header: 'Account number', sortValue: v => v.account_number, render: v => <span className="tabular-nums text-slate-600">{v.account_number ?? '—'}</span> },
  { key: 'updated', header: 'Updated', sortValue: v => v.updated_at, render: v => <span className="text-slate-500">{centralTime(v.updated_at)}</span> },
]

const SHARED_COLUMN: DataTableColumn<Vendor> = {
  key: 'shared', header: 'Shared with', sortValue: v => v.shared_count ?? 0,
  render: v => <span className="text-slate-600">{v.shared_count ? `${v.shared_count} ${v.shared_count === 1 ? 'person' : 'people'}` : 'Admins only'}</span>,
}

// Scoped to this screen so the shared Modal and DataTable stay as they are elsewhere.
const STYLES = `
  .iv h2 { letter-spacing: -0.01em; }
  .iv-press { transition: transform 100ms ease-out, background-color 150ms ease-out; }
  .iv-press:active:not(:disabled) { transform: scale(0.97); }
  .iv div:has(> [role="dialog"]) { padding: 1rem; background: rgb(15 23 42 / 0.3); backdrop-filter: blur(8px); animation: iv-fade 200ms ease-out; }
  .iv [role="dialog"] { max-width: 32rem; max-height: calc(100dvh - 2rem); overflow-y: auto; border-radius: 1.25rem; background: rgb(255 255 255 / 0.94); backdrop-filter: blur(24px) saturate(180%); box-shadow: 0 24px 64px rgb(15 23 42 / 0.25); animation: iv-rise 300ms cubic-bezier(0.22, 1, 0.36, 1); }
  @keyframes iv-fade { from { opacity: 0; } }
  @keyframes iv-rise { from { opacity: 0; transform: translateY(12px) scale(0.96); } }
  @media (prefers-reduced-motion: reduce) { .iv [role="dialog"] { animation: iv-fade 200ms ease-out; } .iv-press:active:not(:disabled) { transform: none; } }
  @media (prefers-reduced-transparency: reduce) { .iv div:has(> [role="dialog"]), .iv [role="dialog"] { backdrop-filter: none; } .iv [role="dialog"] { background: #fff; } }
  @media (prefers-contrast: more) { .iv [role="dialog"] { background: #fff; border: 1px solid #0f172a; } }
`

async function call(url: string, method = 'GET', body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'Something went wrong')
  return data
}

export default function InternalVendors({ superAdmin }: { superAdmin: boolean }) {
  const [vendors, setVendors] = useState<Vendor[] | null>(null)
  const [admins, setAdmins] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null) // vendor id, or 'new'
  const [form, setForm] = useState<Form>(EMPTY)
  const [saved, setSaved] = useState<Form>(EMPTY)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }, [])

  const load = useCallback(async () => {
    const data = await call(API)
    setVendors(data.vendors)
    setAdmins(data.admins)
  }, [])

  useEffect(() => { run(load) }, [run, load])

  const columns = useMemo(() => superAdmin ? [...COLUMNS, SHARED_COLUMN] : COLUMNS, [superAdmin])
  const canEdit = superAdmin
  const isNew = selected === 'new'

  const open = (id: string) => run(async () => {
    const fresh = id === 'new'
    const data = fresh ? {} : await call(`${API}/${id}`)
    const next = Object.fromEntries(FIELDS.map(([key]) => [key, data[key] ?? ''])) as Form
    setPeople(superAdmin && !fresh ? (await call(`${API}/${id}/grants`)).people : null)
    setForm(next)
    setSaved(next)
    setShow(fresh)
    setSelected(id)
  })

  // Escape and backdrop clicks land here too, so typed changes are never dropped silently.
  const close = () => {
    const dirty = canEdit && FIELDS.some(([key]) => form[key] !== saved[key])
    if (dirty && !confirm('Discard your changes?')) return
    setError('')
    setSelected(null)
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) return
    run(async () => {
      if (isNew) await call(API, 'POST', form)
      else await call(`${API}/${selected}`, 'PATCH', form)
      setSelected(null)
      await load()
    })
  }

  const remove = () => {
    if (!confirm(`Delete ${form.name}?`)) return
    run(async () => {
      await call(`${API}/${selected}`, 'DELETE')
      setSelected(null)
      await load()
    })
  }

  const share = (userId: string, grant: boolean) => run(async () => {
    await call(`${API}/${selected}/grants`, grant ? 'POST' : 'DELETE', { user_id: userId })
    setPeople((await call(`${API}/${selected}/grants`)).people)
    await load()
  })

  const errorMessage = error && <p role="alert" className="rounded-xl bg-danger-50 px-4 py-2 text-sm text-danger-600">{error}</p>
  const sharedWith = people?.filter(p => p.shared) ?? []
  const notShared = people?.filter(p => !p.shared) ?? []

  return (
    <div className="iv space-y-4 p-6">
      <style>{STYLES}</style>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-sm">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300"><Lock className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Restricted area</p>
          <p className="text-xs text-slate-300">
            {superAdmin
              ? 'You can see every vendor and choose who else sees each one. Admin status alone does not grant access.'
              : 'You can see only the vendors shared with you. Admin status alone does not grant access.'}
          </p>
        </div>
        <span className="rounded-full border border-emerald-300/40 px-3 py-1 text-xs font-semibold text-emerald-300">Logins encrypted</span>
      </div>
      {!selected && errorMessage}

      <div className="grid items-start gap-6 lg:grid-cols-4">
        <section className="min-w-0 space-y-3 lg:col-span-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Vendors {vendors && <span className="font-normal text-slate-400">{vendors.length}</span>}
            </h2>
            {superAdmin && <button type="button" className={primary} disabled={busy} onClick={() => open('new')}>Add vendor</button>}
          </div>
          <DataTable
            rows={vendors ?? []}
            columns={columns}
            loading={!vendors && !error}
            emptyMessage={vendors ? (superAdmin ? 'No vendors yet. Use Add vendor to save the first login.' : 'Nothing is shared with you right now.') : 'Could not load vendors.'}
            getRowKey={v => v.id}
            onRowClick={v => { if (!busy) open(v.id) }}
            minWidth="560px"
          />
        </section>

        <aside className={`${card} p-4`}>
          <h2 className="text-lg font-semibold text-slate-900">Administrators</h2>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">Only they see every vendor. They choose who else can see each one.</p>
          <ul className="divide-y divide-slate-100">
            {admins.map(name => (
              <li key={name} className="flex items-center gap-3 py-2.5">
                <Avatar name={name} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{name}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <Modal open={!!selected} onClose={close} title={isNew ? 'New vendor' : saved.name}>
        <form onSubmit={save} className="space-y-3">
          {!canEdit && <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Lock className="h-3.5 w-3.5" />Shared with you. View only.</p>}
          {errorMessage}
          {FIELDS.map(([key, label]) => (
            <div key={key}>
              <div className="mb-1 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <label htmlFor={`iv-${key}`} className="text-xs font-semibold text-slate-500">{label}</label>
                  {(key === 'username' || key === 'password') && <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><Lock className="h-3 w-3" />Encrypted</span>}
                </span>
                <span className="flex items-center gap-2">
                  {key === 'password' && <button type="button" className={small} aria-pressed={show} onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button>}
                  {(key === 'username' || key === 'password') && form[key] && <CopyButton value={form[key]} />}
                </span>
              </div>
              {key === 'notes' ? (
                <textarea id={`iv-${key}`} rows={3} readOnly={!canEdit} className={input} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />
              ) : (
                <input
                  id={`iv-${key}`}
                  type={key === 'password' && !show ? 'password' : 'text'}
                  autoComplete={key === 'password' ? 'new-password' : 'off'}
                  required={key === 'name'}
                  readOnly={!canEdit}
                  className={input}
                  value={form[key]}
                  onChange={e => setForm({ ...form, [key]: e.target.value })}
                />
              )}
            </div>
          ))}

          {canEdit && !isNew && people && (
            <div className="space-y-2 border-t border-slate-200/70 pt-3">
              <p className="text-xs font-semibold text-slate-500">Shared with</p>
              {sharedWith.length === 0
                ? <p className="text-sm text-slate-500">Only the administrators can see this vendor.</p>
                : (
                  <ul className="divide-y divide-slate-100">
                    {sharedWith.map(p => (
                      <li key={p.id} className="flex items-center gap-3 py-2">
                        <Avatar name={p.name} />
                        <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{p.name}</span>
                        <button type="button" className={small} disabled={busy} aria-label={`Stop sharing with ${p.name}`} onClick={() => share(p.id, false)}>Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              <select aria-label="Share with a person" className={input} value="" disabled={busy} onChange={e => e.target.value && share(e.target.value, true)}>
                <option value="">Share with...</option>
                {notShared.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            {canEdit && !isNew && <button type="button" className="iv-press rounded-full px-3 py-2 text-sm font-semibold text-danger-600 hover:bg-danger-50 disabled:opacity-50" disabled={busy} onClick={remove}>Delete</button>}
            <button type="button" className={`${quiet} ml-auto`} onClick={close}>{canEdit ? 'Cancel' : 'Close'}</button>
            {canEdit && <button type="submit" className={primary} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>}
          </div>
        </form>
      </Modal>
    </div>
  )
}
