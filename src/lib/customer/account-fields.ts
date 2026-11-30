// Customer columns added by the Insightly import, plus the imported password.

// Both lists must match the check constraints in the 20261111120000 migration.
export const PRODUCT_LINES = [
  'Print', 'Promo', 'Office Supply & Stock & Toner', 'Signs', 'Packaging',
  'Warehouse & Carrier & Courier', 'Artwork', 'Other',
]
export const SPECIALITIES = [
  'Apparel - Decorator', 'Apparel - Blank Warehouse', 'Hard Goods', 'Hats', 'USB', 'Awards',
  'Pins & Jewlery', 'Namebadge', 'Checks, Stationary, Forms & Envelopes', 'Commercial & Long Run',
  'Signs', 'Large Format', 'Folders', 'Ribbon & Thermal', 'Toner', 'Mailing', 'Labels & Tags',
  'Safety Apparel/PPE',
]

export type AccountField = {
  key: string
  label: string
  type?: 'checkbox' | 'textarea'
  options?: string[]
  copy?: boolean
}

export const ACCOUNT_FIELDS: AccountField[] = [
  { key: 'company_type', label: 'Company Type' },
  { key: 'arcon_account_number', label: 'Arcon Account Number', copy: true },
  { key: 'arcon_username', label: 'Arcon Username', copy: true },
  { key: 'arcon_password', label: 'Arcon Password', copy: true },
  { key: 'premier_group_member', label: 'Premier Group Member', type: 'checkbox' },
  { key: 'is_mta', label: 'MTA', type: 'checkbox' },
  { key: 'product_line', label: 'Product Line', options: PRODUCT_LINES },
  { key: 'speciality', label: 'Speciality', options: SPECIALITIES },
  { key: 'online_store', label: 'Online Store' },
  // The email fields can carry cutoff times after the address, so they stay free text.
  { key: 'orders_email', label: 'Orders Email' },
  { key: 'rush_order_email', label: 'Rush Order Email' },
  { key: 'artwork_email', label: 'Artwork Email' },
  { key: 'rush_art_email', label: 'Rush Art Email' },
  { key: 'virtuals_email', label: 'Virtuals Email' },
  { key: 'samples_email', label: 'Samples Email' },
  { key: 'spec_sample_email', label: 'Spec Sample Email' },
  { key: 'customer_service_email', label: 'Customer Service Email' },
  { key: 'additional_information', label: 'Additional Information', type: 'textarea' },
]

/** Only the fields that have a value. An unchecked box counts as empty. */
export function filledAccountFields(customer: Record<string, unknown>): { label: string; value: string; copy: boolean }[] {
  return ACCOUNT_FIELDS.flatMap(({ key, label, copy = false }) => {
    const raw = customer[key]
    // Passwords keep their spaces exactly as typed.
    const value = raw === true ? 'Yes' : typeof raw !== 'string' ? '' : key === 'arcon_password' ? raw : raw.trim()
    return value ? [{ label, value, copy }] : []
  })
}
