'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArtworkUploadModal } from '@/components/crm/customer/ArtworkUploadModal'
import { HatConceptEmailPanel } from './HatConceptEmailPanel'
import type { ArtworkItem } from '@/hooks/useArtwork'
import { WARNING_LABELS, type ArtworkAnalysis } from '@/lib/artwork/warnings'
import { designKey, METHOD_LABELS } from '@/lib/hat-mockup/decorations'

type Selection = {
  customerId?: string | null
  customerName?: string | null
  artworkId?: string | null
  styleId?: string | null
  colorId?: string | null
  method?: string | null
  heightIn?: number | null
  offsetYIn?: number | null
  occasion?: string | null
  quantity?: number | null
  budgetTarget?: number | null
  decorations?: Decoration[]
}
type Decoration = {
  artworkId?: string | null
  location: 'front' | 'left' | 'right' | 'back'
  method?: string | null
  heightIn?: number | null
  offsetYIn?: number | null
  notes?: string | null
}
type InitialConcept = {
  id: string | null
  title: string
  imageUrl: string | null
  selection: Selection
}
type AskOption = { label: string; value: string; hex?: string | null }
type Preview = { id: string; dataUrl: string; title: string; heightIn: number; widthIn: number; clamped: boolean; selection: Selection }
type UiMessage = {
  role: 'user' | 'assistant'
  text: string
  activity?: string[]
  ask?: { question: string; options: AskOption[] } | null
  previews?: Preview[]
}
type Style = {
  id: string
  brand: string
  style_number: string
  name: string
  profile: string | null
  details: string[]
  inventory_status: string
  hat_decoration_methods: { method: string; minimum_quantity: number | null }[]
}
type Color = { id: string; name: string; hex: string | null; hex_secondary: string | null; front_image_url?: string | null; phaseout?: boolean; inventory_checked_at?: string | null; stock?: { oregon: number; texas: number; total: number; nextAvailable: string | null } | null }
type Artwork = ArtworkItem & { ai_analysis?: ArtworkAnalysis | null }
type Current = { dataUrl: string; title: string; heightIn: number; widthIn: number; clamped: boolean }
type Fidelity = { pass: boolean; pixel_diff: number; text_matches: boolean | null; colors_match: boolean | null; placement_ok: boolean | null; notes: string }

const SIZE_STEP = 0.25
const MOVE_STEP = 0.15

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

const post = <T,>(url: string, body: unknown) =>
  getJson<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export function HatMockupAssistant({
  initialCustomer,
  initialConcept,
  realismEnabled,
}: {
  initialCustomer: { id: string; name: string } | null
  initialConcept?: InitialConcept | null
  realismEnabled: boolean
}) {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [starters, setStarters] = useState<{ recent: string[]; team: string[] }>({ recent: [], team: [] })

  const initialSelection = initialConcept?.selection ?? (initialCustomer ? { customerId: initialCustomer.id, customerName: initialCustomer.name } : {})
  const [sel, setSel] = useState<Selection>(initialSelection)
  const [concept, setConcept] = useState(initialConcept?.id ? { id: initialConcept.id, customerId: initialConcept.selection.customerId ?? null } : null)
  // Switching customer (picker or chat) starts a new concept instead of saving onto the old one.
  const conceptId = concept && concept.customerId === (sel.customerId ?? null) ? concept.id : null
  const [current, setCurrent] = useState<Current | null>(initialConcept?.imageUrl ? {
    dataUrl: initialConcept.imageUrl,
    title: initialConcept.title,
    heightIn: initialConcept.selection.heightIn ?? 0,
    widthIn: 0,
    clamped: false,
  } : null)
  const [rendering, setRendering] = useState(false)
  const [compare, setCompare] = useState<Preview[]>([])

  const [styles, setStyles] = useState<Style[]>([])
  const [colors, setColors] = useState<Color[]>([])
  const [logos, setLogos] = useState<Artwork[]>([])
  const [customerQuery, setCustomerQuery] = useState(initialCustomer?.name ?? '')
  const [customerHits, setCustomerHits] = useState<{ id: string; name: string }[]>([])
  const [uploadOpen, setUploadOpen] = useState(false)

  const [realism, setRealism] = useState<{ status: 'idle' | 'loading' | 'done'; dataUrl?: string | null; fidelity?: Fidelity | null; error?: string }>({ status: 'idle' })
  const [showRealistic, setShowRealistic] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ title: string; id: string; version: number } | null>(null)
  const [emailOpen, setEmailOpen] = useState(false)
  // Email always sends the last saved version, so it is blocked while the screen differs from it.
  const [savedKey, setSavedKey] = useState<string | null>(initialConcept?.id ? designKey(initialConcept.selection) : null)

  const logRef = useRef<HTMLDivElement>(null)
  const renderSeq = useRef(0)
  const gridRef = useRef<HTMLDivElement>(null)
  const [panelH, setPanelH] = useState<number | null>(null)

  // Size the two panels to whatever space is left under the header, so the chat input stays on screen.
  useLayoutEffect(() => {
    const measure = () => {
      const top = gridRef.current?.getBoundingClientRect().top ?? 0
      setPanelH(Math.max(560, window.innerHeight - top - 16))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    getJson<{ styles: Style[] }>('/api/marketing/mockups/catalog')
      .then((d) => setStyles(d.styles))
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    const q = sel.customerId ? `?customer_id=${sel.customerId}` : ''
    getJson<{ recent: string[]; team: string[] }>(`/api/marketing/mockups/starters${q}`)
      .then(setStarters)
      .catch(() => {})
  }, [sel.customerId])

  useEffect(() => {
    if (!sel.styleId) return setColors([])
    getJson<{ colors: Color[] }>(`/api/marketing/mockups/catalog?style_id=${sel.styleId}`)
      .then((d) => setColors(d.colors))
      .catch(() => setColors([]))
  }, [sel.styleId])

  useEffect(() => {
    if (!sel.customerId) return setLogos([])
    getJson<Artwork[]>(`/api/marketing/artwork?customer_id=${sel.customerId}`)
      .then(setLogos)
      .catch(() => setLogos([]))
  }, [sel.customerId])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  // Customer typeahead
  useEffect(() => {
    const q = customerQuery.trim()
    if (q.length < 2 || q === sel.customerName) return setCustomerHits([])
    const t = setTimeout(() => {
      getJson<{ customers: { id: string; name: string }[] }>(`/api/marketing/customers?search=${encodeURIComponent(q)}&limit=8`)
        .then((d) => setCustomerHits(d.customers ?? []))
        .catch(() => setCustomerHits([]))
    }, 250)
    return () => clearTimeout(t)
  }, [customerQuery, sel.customerName])

  const style = useMemo(() => styles.find((s) => s.id === sel.styleId) ?? null, [styles, sel.styleId])
  const logo = useMemo(() => logos.find((l) => l.id === sel.artworkId) ?? null, [logos, sel.artworkId])
  const renderable = !!(sel.colorId && sel.artworkId && sel.method)

  const render = useCallback(async (next: Selection) => {
    if (!(next.colorId && next.artworkId && next.method)) return
    const seq = ++renderSeq.current
    setRendering(true)
    setError(null)
    try {
      const r = await post<Current & { offsetYIn: number; styleId: string }>('/api/marketing/mockups/render', { selection: next })
      if (seq !== renderSeq.current) return
      setCurrent(r)
      setSel((s) => {
        const decorations = [...(s.decorations ?? [])]
        decorations[0] = {
          artworkId: s.artworkId ?? null,
          location: 'front',
          method: s.method ?? null,
          heightIn: r.heightIn,
          offsetYIn: r.offsetYIn,
          notes: decorations[0]?.notes ?? null,
        }
        return { ...s, heightIn: r.heightIn, offsetYIn: r.offsetYIn, styleId: r.styleId, decorations }
      })
      setRealism({ status: 'idle' })
      setShowRealistic(false)
      setSaved(null)
    } catch (e) {
      if (seq === renderSeq.current) setError((e as Error).message)
    } finally {
      if (seq === renderSeq.current) setRendering(false)
    }
  }, [])

  /** Picker change: update selection and re-render without the model. */
  function pick(patch: Selection) {
    const next = { ...sel, ...patch }
    if (patch.styleId !== undefined && patch.styleId !== sel.styleId) {
      next.colorId = null
      const methods = styles.find((s) => s.id === patch.styleId)?.hat_decoration_methods ?? []
      if (next.method && !methods.some((m) => m.method === next.method)) next.method = methods[0]?.method ?? null
      if (!next.method) next.method = methods[0]?.method ?? null
    }
    if (patch.customerId !== undefined && patch.customerId !== sel.customerId) next.artworkId = null
    if (patch.artworkId !== undefined || patch.colorId !== undefined || patch.method !== undefined) next.heightIn = null
    if (patch.artworkId !== undefined || patch.method !== undefined || patch.heightIn !== undefined || patch.offsetYIn !== undefined) {
      const decorations = [...(next.decorations ?? [])]
      decorations[0] = {
        artworkId: next.artworkId ?? null,
        location: 'front',
        method: next.method ?? null,
        heightIn: next.heightIn ?? null,
        offsetYIn: next.offsetYIn ?? null,
        notes: decorations[0]?.notes ?? null,
      }
      next.decorations = decorations
    }
    setSel(next)
    setCompare([])
    render(next)
  }

  function adjust(dh: number, dy: number) {
    const next = { ...sel, heightIn: (sel.heightIn ?? 2) + dh, offsetYIn: (sel.offsetYIn ?? 0) + dy }
    const decorations = [...(next.decorations ?? [])]
    decorations[0] = {
      artworkId: next.artworkId ?? null,
      location: 'front',
      method: next.method ?? null,
      heightIn: next.heightIn,
      offsetYIn: next.offsetYIn,
      notes: decorations[0]?.notes ?? null,
    }
    next.decorations = decorations
    setSel(next)
    render(next)
  }

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    setMessages((m) => [...m, { role: 'user', text: message }])
    setInput('')
    setBusy(true)
    setError(null)
    try {
      const r = await post<{
        session_id: string
        reply: string
        ask: UiMessage['ask']
        previews: Preview[]
        activity: string[]
        state: Selection
      }>('/api/marketing/mockups/chat', { session_id: sessionId, customer_id: sel.customerId, message, selection: sel })
      setSessionId(r.session_id)
      setMessages((m) => [...m, { role: 'assistant', text: r.reply, activity: r.activity, ask: r.ask, previews: r.previews }])
      setSel((s) => ({ ...s, ...r.state }))
      if (r.state.customerName) setCustomerQuery(r.state.customerName)
      const next = { ...sel, ...r.state }
      if (!r.previews.length && (next.artworkId !== sel.artworkId || next.method !== sel.method)) render(next)
      if (r.previews.length) {
        const last = r.previews.at(-1)!
        setCurrent(last)
        setSel((s) => ({ ...s, ...r.state, ...last.selection }))
        setCompare(r.previews.length > 1 ? r.previews : [])
        setRealism({ status: 'idle' })
        setShowRealistic(false)
        setSaved(null)
      }
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: (e as Error).message }])
    } finally {
      setBusy(false)
    }
  }

  function choosePreview(p: Preview) {
    setCurrent(p)
    setSel((s) => ({ ...s, ...p.selection }))
    setRealism({ status: 'idle' })
    setShowRealistic(false)
    setSaved(null)
  }

  async function makeRealistic() {
    setRealism({ status: 'loading' })
    try {
      const r = await post<{ dataUrl: string | null; fidelity: Fidelity | null; error?: string }>('/api/marketing/mockups/realism', { selection: sel })
      setRealism({ status: 'done', dataUrl: r.dataUrl, fidelity: r.fidelity, error: r.error })
      setShowRealistic(!!r.dataUrl)
    } catch (e) {
      setRealism({ status: 'done', dataUrl: null, fidelity: null, error: (e as Error).message })
    }
  }

  async function save() {
    const customerId = sel.customerId ?? logo?.customer_id
    if (!customerId) return setError('Pick the customer to save this mockup to')
    setSaving(true)
    setError(null)
    try {
      const r = await post<{ id: string; title: string; version: number }>('/api/marketing/hat-concepts', {
        session_id: sessionId,
        customer_id: customerId,
        concept_id: conceptId,
        selection: sel,
        status: 'ready_to_share',
      })
      setConcept({ id: r.id, customerId: sel.customerId ?? null })
      setSaved(r)
      setSavedKey(designKey(sel))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  function reset() {
    setSessionId(null)
    setMessages([])
    setConcept(null)
    setSavedKey(null)
    setCurrent(null)
    setCompare([])
    setSaved(null)
    setRealism({ status: 'idle' })
    setSel(initialCustomer ? { customerId: initialCustomer.id, customerName: initialCustomer.name } : {})
    setCustomerQuery(initialCustomer?.name ?? '')
  }

  const unsaved = savedKey !== designKey(sel)
  const selectedColor = colors.find((color) => color.id === sel.colorId)
  const shown = showRealistic && realism.dataUrl ? realism.dataUrl : current?.dataUrl ?? selectedColor?.front_image_url ?? null
  const methodInfo = style?.hat_decoration_methods.find((m) => m.method === sel.method)
  const warnings = (logo?.ai_analysis?.warnings ?? []).map((w) => WARNING_LABELS[w])
  const decorations: Decoration[] = sel.decorations?.length
    ? sel.decorations
    : sel.artworkId || sel.method
      ? [{ artworkId: sel.artworkId, method: sel.method, location: 'front', heightIn: sel.heightIn, offsetYIn: sel.offsetYIn }]
      : []

  function updateDecoration(index: number, patch: Partial<Decoration>) {
    const nextDecorations = [...decorations]
    nextDecorations[index] = { ...nextDecorations[index], ...patch, location: index === 0 ? 'front' : (patch.location ?? nextDecorations[index].location) }
    const next: Selection = { ...sel, decorations: nextDecorations }
    if (index === 0) {
      next.artworkId = nextDecorations[0].artworkId
      next.method = nextDecorations[0].method
      next.heightIn = nextDecorations[0].heightIn
      next.offsetYIn = nextDecorations[0].offsetYIn
    }
    setSel(next)
    setSaved(null)
    if (index === 0 && (patch.artworkId !== undefined || patch.method !== undefined)) render(next)
  }

  function addDecoration() {
    if (!renderable || decorations.length >= 4) return
    const used = new Set(decorations.map((d) => d.location))
    const location = (['left', 'right', 'back'] as const).find((value) => !used.has(value)) ?? 'back'
    setSel((value) => ({
      ...value,
      decorations: [...decorations, { artworkId: value.artworkId, method: value.method, location, notes: '' }],
    }))
    setSaved(null)
  }

  function removeDecoration(index: number) {
    if (index === 0) return
    setSel((value) => ({ ...value, decorations: decorations.filter((_, itemIndex) => itemIndex !== index) }))
    setSaved(null)
  }

  return (
    <div className="w-full p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">
          Start however you like: a customer, a hat, a logo, or what the hats are for. Or use the pickers on the right.
        </p>
        <button onClick={reset} className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white hover:border-purple-300">
          New mockup
        </button>
      </div>

      <div
        ref={gridRef}
        className="grid gap-4 lg:grid-cols-2"
        style={panelH ? ({ '--panel-h': `${panelH}px` } as CSSProperties) : undefined}
      >
        {/* Conversation */}
        <section className="bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[560px] lg:h-[var(--panel-h)]">
          <h2 className="px-4 py-3 border-b border-slate-200 text-xs font-semibold tracking-wider uppercase text-slate-500 flex justify-between">
            <span>Conversation</span>
            {sel.customerName && <span className="normal-case tracking-normal font-medium">Customer: {sel.customerName}</span>}
          </h2>
          <div ref={logRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="space-y-3">
                {starters.recent.length > 0 && <StarterGroup label="Your recent" items={starters.recent} onPick={setInput} />}
                {starters.team.length > 0 && <StarterGroup label="Popular with the team" items={starters.team} onPick={setInput} />}
                <p className="text-xs text-slate-400">Click a suggestion to fill the box, edit it, then send.</p>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'space-y-2'}>
                {m.activity?.map((a, j) => (
                  <div key={j} className="inline-flex mr-2 items-center gap-1.5 text-xs text-slate-500 bg-purple-50 border border-slate-200 rounded-md px-2 py-1">
                    <span className="text-green-600 font-bold">✓</span>
                    {a}
                  </div>
                ))}
                {m.text && (
                  <div
                    className={
                      m.role === 'user'
                        ? 'max-w-[85%] bg-purple-700 text-white rounded-xl rounded-br-sm px-3 py-2 text-sm whitespace-pre-wrap'
                        : 'max-w-[92%] bg-white border border-slate-200 rounded-xl rounded-bl-sm px-3 py-2 text-sm whitespace-pre-wrap'
                    }
                  >
                    {m.text}
                  </div>
                )}
                {m.previews && m.previews.length > 1 && (
                  <div className="flex gap-2 flex-wrap">
                    {m.previews.map((p) => (
                      <button key={p.id} onClick={() => choosePreview(p)} className="w-28 border border-slate-200 rounded-lg p-1 hover:border-purple-600 text-xs text-slate-600">
                        <img src={p.dataUrl} alt={p.title} className="rounded" />
                        {p.title.split(' – ')[0]}
                      </button>
                    ))}
                  </div>
                )}
                {m.ask && i === messages.length - 1 && !busy && (
                  <div className="flex flex-wrap gap-2">
                    {m.ask.options.map((o) => (
                      <button
                        key={o.value + o.label}
                        onClick={() => send(o.value && o.value !== o.label ? `${o.label} [${o.value}]` : o.label)}
                        className="inline-flex items-center gap-1.5 bg-white border border-purple-300 text-purple-700 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-purple-50"
                      >
                        {o.hex && <span className="w-3.5 h-3.5 rounded-full border border-slate-300" style={{ backgroundColor: o.hex }} />}
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="text-xs text-slate-400">Working…</div>}
          </div>
          <form
            className="flex gap-2 p-3 border-t border-slate-200"
            onSubmit={(e) => {
              e.preventDefault()
              send(input)
            }}
          >
            <input
              id="mockup-message"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Richardson trucker with the vertical logo for Rapal"
              className="flex-1 min-w-0 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
              aria-label="Message"
            />
            <button type="submit" disabled={busy || !input.trim()} className="px-4 bg-purple-700 text-white rounded-lg text-sm font-semibold disabled:opacity-40">
              Send
            </button>
          </form>
        </section>

        {/* Mockup + pickers */}
        <section className="bg-white border border-slate-200 rounded-2xl flex flex-col lg:h-[var(--panel-h)]">
          <h2 className="px-4 py-3 border-b border-slate-200 text-xs font-semibold tracking-wider uppercase text-slate-500 flex justify-between">
            <span>Mockup</span>
            <span className="normal-case tracking-normal font-medium">{rendering ? 'Rendering…' : current?.title ?? 'Waiting for a hat'}</span>
          </h2>
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            <div className="relative mx-auto w-full max-w-[460px] aspect-square bg-white border border-slate-200 rounded-lg overflow-hidden">
              {shown ? (
                <img src={shown} alt={current?.title ?? 'Hat mockup'} className={`w-full h-full object-contain ${rendering ? 'opacity-60' : ''}`} />
              ) : (
                <div className="absolute inset-0 grid place-items-center text-sm text-slate-400 p-6 text-center">
                  The Richardson product image appears here as you narrow down the hat.
                </div>
              )}
            </div>

            {compare.length > 1 && (
              <div className="grid grid-cols-3 gap-2 max-w-[460px] mx-auto">
                {compare.map((p) => (
                  <button key={p.id} onClick={() => choosePreview(p)} className={`border rounded-md p-1 text-xs ${current?.dataUrl === p.dataUrl ? 'border-purple-700' : 'border-slate-200'}`}>
                    <img src={p.dataUrl} alt={p.title} />
                  </button>
                ))}
              </div>
            )}

            {/* Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block relative">
                <span className="text-xs font-semibold text-slate-500">Customer</span>
                <input
                  id="mockup-customer"
                  value={customerQuery}
                  onChange={(e) => setCustomerQuery(e.target.value)}
                  placeholder="Search customers"
                  className="mt-1 w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
                {customerHits.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow">
                    {customerHits.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        className="block w-full text-left px-3 py-1.5 hover:bg-purple-50"
                        onClick={() => {
                          setCustomerQuery(c.name)
                          setCustomerHits([])
                          pick({ customerId: c.id, customerName: c.name })
                        }}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-500">Logo</span>
                <div className="mt-1 flex gap-2">
                  <select
                    id="mockup-logo"
                    value={sel.artworkId ?? ''}
                    onChange={(e) => pick({ artworkId: e.target.value || null })}
                    disabled={!sel.customerId}
                    className="flex-1 min-w-0 border border-slate-200 rounded-lg px-2 py-1.5 disabled:bg-slate-50"
                  >
                    <option value="">{sel.customerId ? 'Choose a logo' : 'Pick a customer first'}</option>
                    {logos.map((l) => (
                      <option key={l.id} value={l.id} disabled={l.is_drive_link || !!l.dropbox_url}>
                        {l.name}
                        {l.is_drive_link || l.dropbox_url ? ' (link, not usable)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!sel.customerId}
                    onClick={() => setUploadOpen(true)}
                    className="px-2 border border-slate-200 rounded-lg text-xs disabled:opacity-40"
                  >
                    Upload
                  </button>
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-500">Hat</span>
                <select
                  id="mockup-style"
                  value={sel.styleId ?? ''}
                  onChange={(e) => pick({ styleId: e.target.value || null })}
                  className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-1.5"
                >
                  <option value="">{styles.length ? 'Choose a hat' : 'Catalog not synced yet'}</option>
                  {styles.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.brand} {s.style_number} · {s.name.replace(`${s.brand} `, '')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-500">Decoration</span>
                <select
                  id="mockup-method"
                  value={sel.method ?? ''}
                  onChange={(e) => pick({ method: e.target.value || null })}
                  disabled={!style}
                  className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-1.5 disabled:bg-slate-50"
                >
                  <option value="">Choose decoration</option>
                  {(style?.hat_decoration_methods ?? []).map((m) => (
                    <option key={m.method} value={m.method}>
                      {METHOD_LABELS[m.method] ?? m.method}
                      {m.minimum_quantity ? ` (min ${m.minimum_quantity})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rounded-[10px] border border-purple-100 bg-purple-50/40 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-purple-950">Design brief</h3>
                  <p className="text-xs text-purple-950/70">Budget is captured as a target only; pricing remains unconfirmed.</p>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  Occasion or use
                  <input value={sel.occasion ?? ''} onChange={(event) => { setSel((value) => ({ ...value, occasion: event.target.value || null })); setSaved(null) }} placeholder="Golf outing" className="mt-1 w-full rounded-lg border border-purple-100 bg-white px-2.5 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Quantity
                  <input value={sel.quantity ?? ''} onChange={(event) => { setSel((value) => ({ ...value, quantity: event.target.value ? Math.max(1, Number(event.target.value)) : null })); setSaved(null) }} type="number" min="1" inputMode="numeric" placeholder="48" className="mt-1 w-full rounded-lg border border-purple-100 bg-white px-2.5 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Budget target / hat
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-500">$</span>
                    <input value={sel.budgetTarget ?? ''} onChange={(event) => { setSel((value) => ({ ...value, budgetTarget: event.target.value ? Math.max(0.01, Number(event.target.value)) : null })); setSaved(null) }} type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="20.00" className="w-full rounded-lg border border-purple-100 bg-white py-1.5 pl-6 pr-2.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
                  </div>
                </label>
              </div>
            </div>

            {colors.length > 0 && (
              <div>
                <span className="text-xs font-semibold text-slate-500">Color ({colors.length})</span>
                <div className="mt-1 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {colors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.name}
                      aria-label={c.name}
                      onClick={() => pick({ colorId: c.id })}
                      className={`w-7 h-7 rounded-full border-2 ${sel.colorId === c.id ? 'border-purple-700' : 'border-slate-200'}`}
                      style={{ background: c.hex_secondary ? `linear-gradient(135deg, ${c.hex ?? '#ccc'} 50%, ${c.hex_secondary} 50%)` : c.hex ?? '#ccc' }}
                    />
                  ))}
                </div>
                {sel.colorId && <p className="text-xs text-slate-500 mt-1">{colors.find((c) => c.id === sel.colorId)?.name}</p>}
              </div>
            )}

            {renderable && (
              <div className="space-y-2 border-t border-purple-100 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Decorations</h3>
                    <p className="text-xs text-slate-600">The front is previewed. Side and back entries are saved for production review.</p>
                  </div>
                  <button type="button" onClick={addDecoration} disabled={decorations.length >= 4} className="rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-40">Add decoration</button>
                </div>
                <div className="space-y-2">
                  {decorations.map((decoration, index) => (
                    <div key={`${index}-${decoration.location}`} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[100px_minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <label className="text-xs font-semibold text-slate-600">
                        Location
                        {index === 0 ? (
                          <span className="mt-1 block rounded-lg bg-purple-50 px-2.5 py-2 text-purple-800">Front</span>
                        ) : (
                          <select value={decoration.location} onChange={(event) => updateDecoration(index, { location: event.target.value as Decoration['location'] })} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300">
                            <option value="left">Left</option><option value="right">Right</option><option value="back">Back</option>
                          </select>
                        )}
                      </label>
                      <label className="text-xs font-semibold text-slate-600">
                        Artwork
                        <select value={decoration.artworkId ?? ''} onChange={(event) => updateDecoration(index, { artworkId: event.target.value || null })} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300">
                          {!decoration.artworkId && <option value="">Choose artwork</option>}
                          {logos.filter((item) => !item.is_drive_link && !item.dropbox_url).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                      </label>
                      <label className="text-xs font-semibold text-slate-600">
                        Method
                        <select value={decoration.method ?? ''} onChange={(event) => updateDecoration(index, { method: event.target.value || null })} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300">
                          {!decoration.method && <option value="">Choose method</option>}
                          {(style?.hat_decoration_methods ?? []).map((item) => <option key={item.method} value={item.method}>{METHOD_LABELS[item.method] ?? item.method}</option>)}
                        </select>
                      </label>
                      {index > 0 && <button type="button" onClick={() => removeDecoration(index)} className="self-end rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Remove</button>}
                      <label className="text-xs font-semibold text-slate-600 sm:col-span-full">
                        Production notes
                        <input value={decoration.notes ?? ''} onChange={(event) => updateDecoration(index, { notes: event.target.value })} placeholder={index === 0 ? 'Optional notes for the front decoration' : 'Size, position or production intent'} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-normal focus:outline-none focus:ring-2 focus:ring-purple-300" />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {current && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">Size</dt>
                <dd className="font-medium">
                  {current.heightIn} in tall{current.widthIn ? ` × ${current.widthIn} in wide` : ''}{current.clamped ? ' (limited by placement rules)' : ''}
                </dd>
                {methodInfo && (
                  <>
                    <dt className="text-slate-500">Decoration</dt>
                    <dd className="font-medium">
                      {METHOD_LABELS[methodInfo.method] ?? methodInfo.method}
                      {methodInfo.minimum_quantity ? `, minimum ${methodInfo.minimum_quantity}` : ''}
                    </dd>
                  </>
                )}
                {warnings.length > 0 && (
                  <>
                    <dt className="text-slate-500">Logo check</dt>
                    <dd className="text-amber-700 font-medium">Embroidery: {warnings.join(', ')}</dd>
                  </>
                )}
              </dl>
            )}

            {selectedColor && (
              <div className="text-xs text-slate-600">
                {selectedColor.stock
                  ? `Stock as of ${new Date(selectedColor.inventory_checked_at!).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${selectedColor.stock.oregon.toLocaleString()} Oregon, ${selectedColor.stock.texas.toLocaleString()} Texas${selectedColor.stock.nextAvailable ? ` · more ${selectedColor.stock.nextAvailable}` : ''}`
                  : 'Stock: not verified'}
                {selectedColor.phaseout && <span className="ml-2 font-semibold text-amber-700">Closeout</span>}
              </div>
            )}

            {renderable && (
              <div className="flex flex-wrap gap-2">
                <AdjustButton label="Smaller" onClick={() => adjust(-SIZE_STEP, 0)} disabled={rendering} />
                <AdjustButton label="Bigger" onClick={() => adjust(SIZE_STEP, 0)} disabled={rendering} />
                <AdjustButton label="Up" onClick={() => adjust(0, -MOVE_STEP)} disabled={rendering} />
                <AdjustButton label="Down" onClick={() => adjust(0, MOVE_STEP)} disabled={rendering} />
                {realismEnabled && current && (
                  <AdjustButton
                    label={realism.status === 'loading' ? 'Making it realistic…' : 'Realistic version'}
                    onClick={makeRealistic}
                    disabled={rendering || realism.status === 'loading'}
                  />
                )}
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || rendering || !current}
                  className="ml-auto px-3 py-1.5 bg-purple-700 text-white rounded-lg text-sm font-semibold disabled:opacity-40"
                >
                  {saving ? 'Saving…' : conceptId ? 'Save new version' : 'Save concept'}
                </button>
                {conceptId && (
                  <button type="button" onClick={() => setEmailOpen(true)} disabled={saving || rendering || unsaved} title={unsaved ? 'Save your changes before emailing' : undefined} className="rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-sm font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-40">
                    Prepare email
                  </button>
                )}
              </div>
            )}

            {realism.status === 'done' && (
              <div className={`text-xs rounded-lg px-3 py-2 ${realism.dataUrl ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`}>
                {realism.dataUrl ? (
                  <span className="flex items-center gap-3">
                    Realistic version passed the logo check.
                    <button className="underline" onClick={() => setShowRealistic((v) => !v)}>
                      Show {showRealistic ? 'flat' : 'realistic'}
                    </button>
                  </span>
                ) : (
                  realism.error ?? `Realistic version changed the logo (${realism.fidelity?.notes || 'failed the check'}), so the flat mockup is kept.`
                )}
              </div>
            )}

            {conceptId && unsaved && (
              <div className="text-xs rounded-lg px-3 py-2 bg-amber-50 text-amber-800">Unsaved changes. Save a new version before emailing.</div>
            )}

            {saved && !unsaved && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-green-600 bg-green-50 px-3 py-2 text-sm text-green-800">
                <span>Saved as <b>{saved.title}</b>.</span>
                {sel.customerId && <Link className="font-semibold text-purple-700" href={`/sales/customers/${sel.customerId}`}>Open customer</Link>}
              </div>
            )}

            {error && <div className="text-sm rounded-lg px-3 py-2 bg-red-50 text-red-700">{error}</div>}

            <p className="text-xs text-slate-500 bg-purple-50 border border-slate-200 rounded-lg px-3 py-2">
              <b className="text-slate-700">Catalog source:</b> Richardson products in The Arc&apos;s cached catalog. Mockups
              are concepts, not production proofs. Stock can change; availability and pricing require human confirmation.
            </p>
          </div>
        </section>
      </div>

      {sel.customerId && (
        <ArtworkUploadModal
          open={uploadOpen}
          customerId={sel.customerId}
          onClose={() => setUploadOpen(false)}
          onAdded={(item) => {
            setLogos((l) => [item, ...l])
            setUploadOpen(false)
            pick({ artworkId: item.id })
          }}
        />
      )}
      {conceptId && <HatConceptEmailPanel conceptId={conceptId} open={emailOpen} onClose={() => setEmailOpen(false)} />}
    </div>
  )
}

function StarterGroup({ label, items, onPick }: { label: string; items: string[]; onPick: (t: string) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-bold tracking-wider uppercase text-slate-400">{label}</div>
      {items.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onPick(t)}
          className="block w-full text-left bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm hover:border-purple-300 hover:bg-purple-50"
        >
          {t}
        </button>
      ))}
    </div>
  )
}

function AdjustButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm hover:border-purple-300 disabled:opacity-40"
    >
      {label}
    </button>
  )
}
