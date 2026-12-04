'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { opportunityStatusBadge } from '@/lib/badges'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { FilterPillGroup, type FilterPillOption } from '@/components/ui/FilterPill'
import { MultiSelect, type MultiSelectOption } from '@/components/ui/MultiSelect'
import { PageHeader } from '@/components/layout/PageHeader'
import { DetailModal } from '@/components/ui/DetailModal'
import { SearchInput } from '@/components/ui/SearchInput'
import { useGridPrefs } from '@/hooks/useGridPrefs'
import { useDetailModal } from '@/hooks/useDetailModal'
import { OpportunityDetail } from '@/components/crm/opportunity/OpportunityDetail'
import { CloseReasonModal } from '@/components/crm/opportunity/CloseReasonModal'
import { StageTip } from '@/components/crm/opportunity/StageTip'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useResponsibleOptions } from '@/hooks/useResponsibleOptions'
import { responsibleLabel } from '@/lib/crm/responsible-options'
import { parseGridPrefs, DEFAULT_GRID_PREFS, type OpportunityGridPrefs } from '@/lib/crm/opportunity-grid-prefs'

const PAGE_SIZE = 100
const PAGE_KEY = 'marketing/opportunities'
const PREFS_KEY_PREFIX = 'opportunityGridPrefs:'

type TagOption = { id: string; name: string; color: string }

type OppListItem = {
  id: string
  name: string
  customer_id: string
  customer_name: string | null
  contact_name: string | null
  responsible_user_name: string | null
  pipeline_stage: string | null
  value: number | null
  probability: number | null
  status: 'open' | 'won' | 'lost' | 'stalled'
  forecast_close_date: string | null
  created_at: string
  updated_at: string
  tags: TagOption[]
}

type StatusFilter = '' | 'open' | 'won' | 'lost' | 'stalled'

const STAGES = ['Send Quote', 'Follow Up on Quote', 'Quote Accepted', 'Send Thank You Email']

const STATUS_OPTIONS: FilterPillOption<StatusFilter>[] = [
  { value: '', label: 'All', color: 'slate' },
  { value: 'open', label: 'Open', color: 'blue' },
  { value: 'won', label: 'Won', color: 'green' },
  { value: 'lost', label: 'Lost', color: 'red' },
  { value: 'stalled', label: 'Stalled', color: 'amber' },
]

function PipelineMini({ stage, status }: { stage: string | null; status: string }) {
  const isClosed = status === 'won' || status === 'lost'
  const currentIdx = stage ? STAGES.indexOf(stage) : -1

  return (
    <div className="flex items-center gap-0 min-w-[180px]">
      {STAGES.map((s, idx) => {
        const isActive = s === stage
        const isPast = currentIdx > idx
        const segColor = isClosed
          ? status === 'won'
            ? 'bg-green-100 text-green-700'
            : 'bg-red-50 text-red-400'
          : isActive
          ? 'bg-purple-700 text-white'
          : isPast
          ? 'bg-purple-100 text-purple-600'
          : 'bg-slate-100 text-slate-400'
        const arrowColor = isClosed
          ? status === 'won'
            ? 'border-l-green-100'
            : 'border-l-red-50'
          : isActive
          ? 'border-l-purple-700'
          : isPast
          ? 'border-l-purple-100'
          : 'border-l-slate-100'

        return (
          <div key={s} className="flex items-center flex-1 min-w-0">
            <StageTip stage={s} className="flex flex-1 min-w-0">
            <div
              className={`flex-1 py-1 text-[10px] font-medium text-center truncate ${segColor} ${idx === 0 ? 'rounded-l' : ''} ${idx === STAGES.length - 1 ? 'rounded-r' : ''}`}
            />
            </StageTip>
            {idx < STAGES.length - 1 && (
              <div className={`w-0 h-0 border-t-[10px] border-b-[10px] border-l-[7px] border-t-transparent border-b-transparent z-10 -mx-px flex-shrink-0 ${arrowColor}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// Status badge that opens a small menu: close the deal as Won or Lost, or Delete it.
// The menu is position:fixed so the table's horizontal scroll container can't clip it.
function StatusMenu({ opp, onWon, onLost, onReopen, onDelete }: { opp: OppListItem; onWon: () => void; onLost: () => void; onReopen: () => void; onDelete: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  useEscapeKey(() => setPos(null), !!pos)
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [pos])

  const canClose = opp.status === 'open' || opp.status === 'stalled'
  const item = 'block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50'
  const pick = (fn: () => void) => () => { setPos(null); fn() }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { x: r.left, y: r.bottom + 4 })
        }}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold capitalize ${opportunityStatusBadge(opp.status) ?? 'bg-slate-100 text-slate-600'}`}
      >
        {opp.status}
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
      </button>
      {pos && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div role="menu" style={{ left: pos.x, top: pos.y }} className="fixed z-50 w-36 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
            {canClose && <button role="menuitem" onClick={pick(onWon)} className={`${item} text-green-700`}>Won</button>}
            {canClose && <button role="menuitem" onClick={pick(onLost)} className={`${item} text-red-700`}>Lost</button>}
            {(opp.status === 'won' || opp.status === 'lost') && <button role="menuitem" onClick={pick(onReopen)} className={`${item} text-slate-700`}>Re-open</button>}
            <button role="menuitem" onClick={pick(onDelete)} title="Remove an opportunity that is no longer relevant" className={`${item} text-slate-600 hover:text-red-600`}>Delete</button>
          </div>
        </>
      )}
    </div>
  )
}

function fmt$(val: number | null) {
  if (val == null) return '—'
  return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 0 })
}

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function isOverdue(iso: string | null) {
  if (!iso) return false
  return new Date(iso) < new Date()
}

export default function OpportunitiesPage() {
  const router = useRouter()
  const responsibleOptions = useResponsibleOptions()
  const [opps, setOpps] = useState<OppListItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [allTags, setAllTags] = useState<TagOption[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('')
  const [stageFilter, setStageFilter] = useState<string[]>([])
  const [responsibleFilter, setResponsibleFilter] = useState<string[]>([])
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [sort, setSort] = useState<OpportunityGridPrefs['sort']>(DEFAULT_GRID_PREFS.sort)
  const [page, setPage] = useState(1)
  const [closing, setClosing] = useState<{ opp: OppListItem; result: 'won' | 'lost' } | null>(null)

  useEffect(() => {
    fetch('/api/marketing/tags').then((r) => r.json()).then((d) => { if (Array.isArray(d)) setAllTags(d) })
  }, [])

  const { ready: prefsReady } = useGridPrefs(
    PREFS_KEY_PREFIX, parseGridPrefs,
    { search, status: statusFilter, stages: stageFilter, responsible: responsibleFilter, tags: tagFilter, sort } satisfies OpportunityGridPrefs,
    (p) => { setSearch(p.search); setStatusFilter(p.status); setStageFilter(p.stages); setResponsibleFilter(p.responsible); setTagFilter(p.tags); setSort(p.sort) },
  )

  const [debouncedSearch, setDebouncedSearch] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  // Only the newest request may write results; slower older ones are ignored.
  const latestRequest = useRef(0)

  const fetchOpps = useCallback(async (currentPage: number) => {
    const requestId = ++latestRequest.current
    setLoading(true)
    const params = new URLSearchParams()
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
    if (responsibleFilter.length > 0) params.set('responsible', responsibleFilter.join(','))
    if (statusFilter) params.set('status', statusFilter)
    if (stageFilter.length > 0) params.set('stage', stageFilter.join(','))
    if (tagFilter.length > 0) params.set('tag_id', tagFilter.join(','))
    params.set('sort', sort.key)
    params.set('dir', sort.direction)
    params.set('page', String(currentPage))
    params.set('limit', String(PAGE_SIZE))
    try {
      const res = await fetch(`/api/marketing/opportunities?${params}`)
      const data = await res.json()
      if (requestId !== latestRequest.current) return
      setOpps(Array.isArray(data.items) ? data.items : [])
      setTotal(typeof data.total === 'number' ? data.total : 0)
    } finally {
      if (requestId === latestRequest.current) setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, statusFilter, JSON.stringify(stageFilter), JSON.stringify(responsibleFilter), JSON.stringify(tagFilter), sort.key, sort.direction])

  useEffect(() => { setPage(1) }, [search, statusFilter, stageFilter, responsibleFilter, tagFilter])

  useEffect(() => {
    if (prefsReady) fetchOpps(page)
  }, [fetchOpps, page, prefsReady])

  const openCount = opps.filter((o) => o.status === 'open').length
  const openValue = opps
    .filter((o) => o.status === 'open' && o.value != null)
    .reduce((s, o) => s + (o.value ?? 0), 0)

  const activeFilters = !!(search || statusFilter || stageFilter.length || responsibleFilter.length || tagFilter.length)

  const { openId, open: openDetail, close: closeDetail } = useDetailModal(() => fetchOpps(page))

  // Re-opening needs no reason; clears the close reason like the detail view does.
  async function reopenOpportunity(o: OppListItem) {
    const res = await fetch(`/api/marketing/opportunities/${o.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'open', status_reason: null }),
    })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Update failed')
    fetchOpps(page)
  }

  async function closeOpportunity(o: OppListItem, status: 'won' | 'lost', reason: string, completeTasks: boolean) {
    setClosing(null)
    const res = await fetch(`/api/marketing/opportunities/${o.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, status_reason: reason || null, complete_tasks: completeTasks }),
    })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Update failed')
    fetchOpps(page)
  }

  async function deleteOpportunity(o: OppListItem) {
    if (!window.confirm(`Delete "${o.name}"? Use Lost instead if the deal was real and didn't close.`)) return
    const res = await fetch(`/api/marketing/opportunities/${o.id}`, { method: 'DELETE' })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Delete failed')
    fetchOpps(page)
  }

  const columns: DataTableColumn<OppListItem>[] = [
    {
      key: 'name',
      header: 'Name',
      sortValue: () => null, // sorting happens on the server
      render: (o) => <span className="font-medium text-slate-900">{o.name}</span>,
    },
    {
      key: 'customer',
      header: 'Customer',
      sortValue: () => null,
      render: (o) => <span className="text-slate-600">{o.customer_name ?? '—'}</span>,
    },
    {
      key: 'contact',
      header: 'Contact',
      sortValue: () => null,
      render: (o) => <span className="text-slate-600">{o.contact_name ?? '—'}</span>,
      className: 'hidden md:table-cell',
    },
    {
      key: 'value',
      header: 'Value',
      sortValue: () => null,
      render: (o) => <span className="font-semibold text-slate-700">{fmt$(o.value)}</span>,
    },
    {
      key: 'pipeline',
      header: 'Pipeline',
      render: (o) => <PipelineMini stage={o.pipeline_stage} status={o.status} />,
      className: 'hidden lg:table-cell',
      skeletonWidth: '180px',
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: () => null,
      render: (o) => (
        <StatusMenu
          opp={o}
          onWon={() => setClosing({ opp: o, result: 'won' })}
          onLost={() => setClosing({ opp: o, result: 'lost' })}
          onReopen={() => reopenOpportunity(o)}
          onDelete={() => deleteOpportunity(o)}
        />
      ),
    },
    {
      key: 'tags',
      header: 'Tags',
      render: (o) => (
        <div className="flex flex-wrap gap-1">
          {o.tags.length > 0
            ? o.tags.map((t) => (
                <span key={t.id} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold text-white" style={{ backgroundColor: t.color }}>
                  {t.name}
                </span>
              ))
            : <span className="text-slate-300">—</span>
          }
        </div>
      ),
      className: 'hidden xl:table-cell',
    },
    {
      key: 'forecast_close_date',
      header: 'Forecast Close',
      sortValue: () => null,
      render: (o) => (
        <span className={o.forecast_close_date && isOverdue(o.forecast_close_date) && o.status === 'open' ? 'text-red-600 font-medium' : 'text-slate-500'}>
          {fmtDate(o.forecast_close_date)}
        </span>
      ),
      className: 'hidden xl:table-cell',
    },
    {
      key: 'responsible',
      header: 'Responsible',
      render: (o) => <span className="text-slate-600">{responsibleLabel(o.responsible_user_name) ?? '—'}</span>,
      className: 'hidden xl:table-cell',
    },
  ]

  const stageOptions: MultiSelectOption[] = STAGES.map((s) => ({ value: s, label: s }))
  const responsibleSelectOptions: MultiSelectOption[] = responsibleOptions.map((u) => ({ value: u.id, label: u.label }))
  const tagSelectOptions: MultiSelectOption[] = allTags.map((t) => ({ value: t.id, label: t.name, color: t.color }))

  return (
    <>
      <PageHeader title="Opportunities" subtitle="Track deals and pipeline progress" bg="/crm_bg.png" />

      <div className="w-full px-6 py-8">
        <div className="flex items-center justify-end mb-6">
          <button
            onClick={() => router.push('/sales/opportunities/new')}
            className="flex items-center gap-2 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            New Opportunity
          </button>
        </div>

        {/* Pipeline summary */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Open Pipeline</div>
            <div className="text-2xl font-bold text-slate-900">{fmt$(openValue)}</div>
            <div className="text-xs text-slate-400 mt-0.5">{openCount} open opportunit{openCount !== 1 ? 'ies' : 'y'}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Won (This View)</div>
            <div className="text-2xl font-bold text-green-700">
              {fmt$(opps.filter((o) => o.status === 'won').reduce((s, o) => s + (o.value ?? 0), 0))}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">{opps.filter((o) => o.status === 'won').length} won</div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-3 mb-5 flex-wrap items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name or customer…" />
          <MultiSelect
            options={responsibleSelectOptions}
            value={responsibleFilter}
            onChange={setResponsibleFilter}
            placeholder="All Responsible"
            label="Filter by responsible user"
          />
          <FilterPillGroup
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
            label="Status filter"
          />
          <MultiSelect
            options={stageOptions}
            value={stageFilter}
            onChange={setStageFilter}
            placeholder="All Stages"
            label="Filter by stage"
          />
          {allTags.length > 0 && (
            <MultiSelect
              options={tagSelectOptions}
              value={tagFilter}
              onChange={setTagFilter}
              placeholder="All Tags"
              label="Filter by tag"
            />
          )}
        </div>

        <DataTable
          rows={opps}
          columns={columns}
          loading={loading}
          emptyMessage={activeFilters ? 'No opportunities match your filters.' : 'No opportunities yet. Create one to get started.'}
          getRowKey={(o) => o.id}
          onRowClick={(o) => openDetail(o.id)}
          sort={sort}
          onSortChange={(next) => setSort({ key: next.key as OpportunityGridPrefs['sort']['key'], direction: next.direction })}
          pagination={{
            page,
            total,
            pageSize: PAGE_SIZE,
            itemName: 'opportunity',
            itemNamePlural: 'opportunities',
            onPageChange: setPage,
          }}
          minWidth="900px"
        />
      </div>

      <DetailModal open={!!openId} onClose={closeDetail} label="Opportunity">
        {openId && <OpportunityDetail id={openId} onClose={closeDetail} modal />}
      </DetailModal>
      {closing && (
        <CloseReasonModal
          result={closing.result}
          onConfirm={(reason, completeTasks) => closeOpportunity(closing.opp, closing.result, reason, completeTasks)}
          onCancel={() => setClosing(null)}
        />
      )}
    </>
  )
}
