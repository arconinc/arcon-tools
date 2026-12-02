'use client'

import { useEffect, useState } from 'react'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { withGreeting } from '@/lib/hat-concepts/email'

type Contact = { id: string; first_name: string | null; last_name: string | null; title: string | null; email: string }
type Draft = {
  version_id: string
  version: number
  company: string
  contacts: Contact[]
  recipient: string
  subject: string
  body: string
  image_urls: string[]
  contact_id?: string | null
  email_status?: string | null
  email_error?: string | null
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${response.status})`)
  return data as T
}

export function HatConceptEmailPanel({ conceptId, open, onClose }: { conceptId: string; open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [contactId, setContactId] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(null)
    setNotice(null)
    setSent(false)
    json<Draft>(`/api/marketing/hat-concepts/email?concept_id=${conceptId}`)
      .then((value) => {
        setDraft(value)
        setContactId(value.contact_id ?? value.contacts[0]?.id ?? '')
        if (value.email_status === 'failed') setNotice(`Previous send failed: ${value.email_error ?? 'unknown error'}. Review and retry when ready.`)
      })
      .catch((error) => setNotice(error.message))
  }, [conceptId, open])

  function chooseContact(id: string) {
    setContactId(id)
    if (!draft) return
    const contact = draft.contacts.find((item) => item.id === id)
    setDraft({ ...draft, recipient: contact?.email ?? '', body: withGreeting(draft.body, contact?.first_name) })
  }

  function typeRecipient(recipient: string) {
    if (!draft) return
    const contact = draft.contacts.find((item) => item.id === contactId)
    if (contact && contact.email !== recipient) {
      setContactId('')
      setDraft({ ...draft, recipient, body: withGreeting(draft.body, null) })
    } else setDraft({ ...draft, recipient })
  }

  async function send() {
    if (!draft || sending) return
    setSending(true)
    setNotice(null)
    try {
      await json('/api/marketing/hat-concepts/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirm: true,
          version_id: draft.version_id,
          contact_id: contactId || null,
          recipient: draft.recipient,
          subject: draft.subject,
          body: draft.body,
        }),
      })
      setNotice('Email sent and recorded in the customer history.')
      setSent(true)
    } catch (error) {
      setNotice((error as Error).message)
    } finally {
      setSending(false)
    }
  }

  useEscapeKey(onClose, open)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="hat-email-title">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[10px] border border-purple-100 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-purple-100 px-5 py-4">
          <div>
            <h2 id="hat-email-title" className="text-lg font-bold text-slate-900">Review concept email</h2>
            <p className="mt-1 text-sm text-slate-600">Nothing sends until you choose Send email.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-purple-300">Close</button>
        </div>

        {!draft ? (
          <div className="p-8 text-sm text-slate-600">{notice ?? 'Preparing the current concept version…'}</div>
        ) : (
          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-h-0 space-y-4 overflow-y-auto p-5">
              <label className="block text-sm font-semibold text-slate-800">
                CRM contact
                <select value={contactId} onChange={(event) => chooseContact(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300">
                  <option value="">Enter a recipient manually</option>
                  {draft.contacts.map((contact) => (
                    <option key={contact.id} value={contact.id}>{[contact.first_name, contact.last_name].filter(Boolean).join(' ')} · {contact.email}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-800">
                Recipient
                <input value={draft.recipient} onChange={(event) => typeRecipient(event.target.value)} type="email" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
              </label>
              <label className="block text-sm font-semibold text-slate-800">
                Subject
                <input value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
              </label>
              <label className="block text-sm font-semibold text-slate-800">
                Message
                <textarea value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} rows={12} className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 font-normal leading-6 focus:outline-none focus:ring-2 focus:ring-purple-300" />
              </label>
            </div>

            <aside className="min-h-0 overflow-y-auto border-t border-purple-100 bg-purple-50/40 p-5 lg:border-l lg:border-t-0">
              <h3 className="text-sm font-bold text-purple-950">Included concept</h3>
              <p className="mt-1 text-xs text-purple-950/70">{draft.company} · version {draft.version}</p>
              <div className="mt-4 space-y-3">
                {draft.image_urls.map((url, index) => <img key={url} src={url} alt={`Concept view ${index + 1}`} className="w-full rounded-lg border border-purple-100 bg-white object-contain" />)}
              </div>
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">Concept only. Pricing, availability and production feasibility are explicitly left unconfirmed.</p>
            </aside>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-purple-100 px-5 py-4">
          <p className={`text-sm ${notice?.startsWith('Email sent') ? 'text-green-700' : 'text-red-700'}`} role="status">{notice}</p>
          <button type="button" onClick={send} disabled={!draft || sending || sent || !draft.recipient.trim() || !draft.subject.trim() || !draft.body.trim()} className="ml-auto rounded-lg bg-purple-700 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-800 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:cursor-not-allowed disabled:opacity-40">
            {sent ? 'Email sent' : sending ? 'Sending…' : draft?.email_status === 'failed' ? 'Retry email' : 'Send email'}
          </button>
        </div>
      </div>
    </div>
  )
}
