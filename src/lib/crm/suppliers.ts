/** Private bucket. crm_files.url stores `${SUPPLIER_DOCS_BUCKET}:<path>` for files in it. */
export const SUPPLIER_DOCS_BUCKET = 'supplier-documents'

export const PRODUCT_OFFERINGS = [
  'Apparel Decorator',
  'Apparel Wholesale Blanks',
  'Apparel Wholesale & Decorate',
  'Print',
  'Artwork/Design',
  'Packaging - Custom &/or Stock',
  'Promotional Products',
  'Awards',
  'Safety/PPE',
  'Signs/Tradeshow/Tent',
]

export const SUPPLIER_EMAIL_FIELDS = [
  'customer_service_email', 'orders_email', 'artwork_email',
  'rush_order_email', 'rush_art_email', 'samples_email', 'virtuals_email',
] as const

export const SUPPLIER_PHONE_FIELDS = ['phone'] as const

type Values = Record<string, unknown>

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function normalizeWebsite(value: unknown): string {
  const v = text(value)
  return !v || /^https?:\/\//i.test(v) ? v : `https://${v}`
}

/**
 * Returns the first problem, or null. Name and website are required. Format checks only apply
 * to values that changed, so messy imported data never blocks cleanup of an old record.
 */
export function validateSupplier(form: Values, original: Values = {}): string | null {
  if (!text(form.name)) return 'Supplier name is required'
  const website = text(form.website)
  if (!website) return 'Website is required'

  const changed = (field: string) => text(form[field]) !== '' && text(form[field]) !== text(original[field])
  const label = (field: string) => field.replace(/_/g, ' ')

  if (changed('website') && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(website)) return 'Website is not a valid address'
  for (const field of SUPPLIER_EMAIL_FIELDS) {
    if (changed(field) && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(text(form[field]))) return `Enter a single valid email for ${label(field)}`
  }
  for (const field of SUPPLIER_PHONE_FIELDS) {
    if (changed(field) && text(form[field]).replace(/\D/g, '').length < 10) return `${label(field)} needs at least 10 digits`
  }
  return null
}

export const isShowcaseTag = (tag: { name: string }) => /showcase/i.test(tag.name)

export interface VendorFilters {
  search?: string
  specialty?: string
  productLine?: string
  offering?: string
  premier?: boolean
  ids?: string[] | null
}

/** Shared by the supplier list count and data queries. Deleted suppliers are always excluded. */
export function applyVendorFilters<Q>(query: Q, f: VendorFilters): Q {
  let q = (query as any).is('deleted_at', null)
  if (f.search) q = q.ilike('name', `%${f.search}%`)
  if (f.specialty) q = q.eq('specialty', f.specialty)
  if (f.productLine) q = q.eq('product_line', f.productLine)
  if (f.offering) q = q.contains('product_offerings', [f.offering])
  if (f.premier) q = q.eq('premier_group_member', true)
  if (f.ids) q = q.in('id', f.ids)
  return q
}
