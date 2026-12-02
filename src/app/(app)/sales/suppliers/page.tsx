'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { DataTable, type DataTableColumn, FilterPillGroup, type FilterPillOption, MultiSelect, type MultiSelectOption } from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import { isShowcaseTag } from '@/lib/crm/suppliers'
import { DetailModal } from '@/components/ui/DetailModal'
import { SearchInput } from '@/components/ui/SearchInput'
import { SupplierDetailView } from '@/components/crm/supplier/SupplierDetailView'
import { useGridPrefs } from '@/hooks/useGridPrefs'
import { useDetailModal } from '@/hooks/useDetailModal'
import { parseSupplierPrefs, DEFAULT_SUPPLIER_PREFS, type SupplierGridPrefs, type PremierFilter } from '@/lib/crm/supplier-grid-prefs'

const PAGE_SIZE = 50
const PREFS_KEY_PREFIX = 'supplierGridPrefs:'

type TagOption = { id: string; name: string; color: string }

type VendorListItem = {
  id: string
  name: string
  phone: string | null
  website: string | null
  premier_group_member: boolean
  preferred_supplier: boolean
  product_offerings: string[]
  logo_url: string | null
  tags: TagOption[]
  updated_at: string
}

const PREMIER_OPTIONS: FilterPillOption<PremierFilter>[] = [
  {
    value: '',
    label: 'All',
    color: 'purple',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="8" cy="12" r="4" /><circle cx="16" cy="12" r="4" />
      </svg>
    ),
  },
  {
    value: 'premier',
    label: 'Premier',
    color: 'purple',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
    ),
  },
]

export default function VendorsPage() {
  const router = useRouter()
  const [vendors, setVendors] = useState<VendorListItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [allTags, setAllTags] = useState<TagOption[]>([])
  const [search, setSearch] = useState('')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [premierFilter, setPremierFilter] = useState<PremierFilter>('')
  const [sort, setSort] = useState<SupplierGridPrefs['sort']>(DEFAULT_SUPPLIER_PREFS.sort)
  const [page, setPage] = useState(1)
  const { ready: prefsReady } = useGridPrefs(
    PREFS_KEY_PREFIX, parseSupplierPrefs,
    { search, premier: premierFilter, tags: tagFilter, sort } satisfies SupplierGridPrefs,
    (p) => { setSearch(p.search); setPremierFilter(p.premier); setTagFilter(p.tags); setSort(p.sort) },
  )
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    fetch('/api/marketing/tags').then((r) => r.json()).then((d) => { if (Array.isArray(d)) setAllTags(d.filter(isShowcaseTag)) })
  }, [])

  const fetchVendors = useCallback(async (currentPage: number) => {
    setLoading(true)
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (tagFilter.length > 0) params.set('tag_id', tagFilter.join(','))
    if (premierFilter === 'premier') params.set('premier', 'true')
    params.set('sort', sort.key)
    params.set('dir', sort.direction)
    params.set('page', String(currentPage))
    params.set('limit', String(PAGE_SIZE))
    try {
      const res = await fetch(`/api/marketing/vendors?${params}`)
      const data = await res.json()
      setVendors(Array.isArray(data.vendors) ? data.vendors : [])
      setTotal(typeof data.total === 'number' ? data.total : 0)
    } finally {
      setLoading(false)
    }
  }, [search, tagFilter, premierFilter, sort])

  useEffect(() => { setPage(1) }, [search, tagFilter, premierFilter])
  // Never delete something that is no longer on screen.
  useEffect(() => { setSelected(new Set()) }, [search, tagFilter, premierFilter, page])

  useEffect(() => {
    if (!prefsReady) return
    const t = setTimeout(() => fetchVendors(page), 300)
    return () => clearTimeout(t)
  }, [fetchVendors, page, prefsReady])

  const { openId, open: openDetail, close: closeDetail } = useDetailModal(() => fetchVendors(page))

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function deleteSelected() {
    const names = vendors.filter((v) => selected.has(v.id)).map((v) => v.name)
    const preview = names.slice(0, 10).join('\n') + (names.length > 10 ? `\n…and ${names.length - 10} more` : '')
    if (!confirm(`Delete ${names.length} supplier${names.length === 1 ? '' : 's'}?\n\n${preview}`)) return
    setDeleting(true)
    try {
      const res = await fetch('/api/marketing/vendors/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [...selected] }),
      })
      if (!res.ok) { alert('Delete failed'); return }
      setSelected(new Set())
      await fetchVendors(page)
    } finally { setDeleting(false) }
  }
  const vendorColumns: DataTableColumn<VendorListItem>[] = [
    {
      key: 'select',
      header: '',
      render: (v) => (
        <input
          type="checkbox"
          aria-label={`Select ${v.name}`}
          checked={selected.has(v.id)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={() => toggle(v.id)}
          className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-400"
        />
      ),
      className: 'w-10 pr-1',
      skeletonWidth: '16px',
    },
    {
      key: 'logo',
      header: '',
      render: (v) => v.logo_url ? (
        <img
          src={v.logo_url}
          alt=""
          className="h-8 w-8 rounded-md border border-purple-100 bg-white object-cover"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
        />
      ) : (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-purple-100 text-[10px] font-bold text-purple-800">
          {v.name.slice(0, 2).toUpperCase()}
        </div>
      ),
      className: 'w-12 pr-1',
      skeletonWidth: '32px',
    },
    {
      key: 'name',
      header: 'Name',
      render: (v) => <span className="font-semibold text-slate-950">{v.name}</span>,
      sortValue: () => null, // sorting happens on the server
      skeletonWidth: '55%',
    },
    {
      key: 'product_offerings',
      header: 'Product Offerings',
      render: (v) => <span className="text-slate-600">{v.product_offerings?.length ? v.product_offerings.join(', ') : '—'}</span>,
      className: 'hidden md:table-cell',
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (v) => <span className="text-slate-600">{v.phone ?? '—'}</span>,
      sortValue: () => null,
      className: 'hidden md:table-cell',
    },
    {
      key: 'tags',
      header: 'Showcase',
      render: (v) => (
        <div className="flex flex-wrap gap-1">
          {v.tags.some(isShowcaseTag)
            ? v.tags.filter(isShowcaseTag).map((t) => (
                <span key={t.id} className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ backgroundColor: t.color }}>
                  {t.name}
                </span>
              ))
            : <span className="text-slate-400">—</span>
          }
        </div>
      ),
      className: 'hidden lg:table-cell',
    },
    {
      key: 'website',
      header: 'Website',
      render: (v) => v.website
        ? (
          <a href={v.website} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="font-medium text-purple-700 hover:underline">
            {v.website.replace(/^https?:\/\//, '')}
          </a>
        )
        : <span className="text-slate-400">—</span>,
      sortValue: () => null,
      className: 'hidden lg:table-cell',
    },
    {
      key: 'preferred',
      header: 'Preferred',
      render: (v) => v.preferred_supplier
        ? <span className="inline-flex items-center rounded-md border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-purple-700">Preferred</span>
        : <span className="text-slate-400">—</span>,
      sortValue: () => null,
      className: 'hidden lg:table-cell',
    },
    {
      key: 'premier',
      header: 'Premier',
      render: (v) => v.premier_group_member
        ? <span className="inline-flex items-center rounded-md border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-purple-700">Premier</span>
        : <span className="text-slate-400">—</span>,
      sortValue: () => null,
      className: 'hidden lg:table-cell',
    },
  ]

  return (
    <>
      <PageHeader title="Suppliers" subtitle="Supplier organizations and partners" bg="/crm_bg.png" />

      <div className="w-full px-6 py-8">
        <div className="flex items-center justify-end gap-2 mb-6">
          {vendors.length > 0 && (
            <button
              type="button"
              onClick={() => setSelected(selected.size === vendors.length ? new Set() : new Set(vendors.map((v) => v.id)))}
              className="mr-auto text-sm font-medium text-purple-700 hover:underline"
            >
              {selected.size === vendors.length ? 'Clear selection' : 'Select all on this page'}
            </button>
          )}
          {selected.size > 0 && (
            <button
              type="button"
              onClick={deleteSelected}
              disabled={deleting}
              className="px-4 py-2 border border-red-200 text-red-700 text-sm font-semibold rounded-xl hover:bg-red-50 disabled:opacity-60"
            >
              {deleting ? 'Deleting…' : `Delete ${selected.size}`}
            </button>
          )}
          <button
            onClick={() => router.push('/sales/suppliers/new')}
            className="flex items-center gap-2 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            New Supplier
          </button>
        </div>

        <div className="flex gap-3 mb-5 flex-wrap items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search suppliers…" />
          <FilterPillGroup
            options={PREMIER_OPTIONS}
            value={premierFilter}
            onChange={setPremierFilter}
            label="Filter by tier"
          />
          {allTags.length > 0 && (
            <MultiSelect
              options={allTags.map((t): MultiSelectOption => ({ value: t.id, label: t.name, color: t.color }))}
              value={tagFilter}
              onChange={setTagFilter}
              placeholder="All Showcases"
              label="Filter by showcase"
            />
          )}
        </div>

        <DataTable
          rows={vendors}
          columns={vendorColumns}
          loading={loading}
          emptyMessage={search || tagFilter || premierFilter ? 'No vendors match your filters.' : 'No vendors yet. Create one to get started.'}
          getRowKey={(vendor) => vendor.id}
          onRowClick={(vendor) => openDetail(vendor.id)}
          sort={sort}
          onSortChange={(next) => setSort({ key: next.key as SupplierGridPrefs['sort']['key'], direction: next.direction })}
          pagination={{
            page,
            total,
            pageSize: PAGE_SIZE,
            itemName: 'vendor',
            onPageChange: (nextPage) => setPage(Math.min(totalPages, Math.max(1, nextPage))),
          }}
        />
      </div>

      <DetailModal open={!!openId} onClose={closeDetail} label="Supplier">
        {openId && <SupplierDetailView id={openId} onClose={closeDetail} modal />}
      </DetailModal>
    </>
  )
}
