// Customer columns added by the Insightly import. Passwords are deliberately not among them.
const FIELDS = [
  ['company_type', 'Company Type'],
  ['arcon_account_number', 'Arcon Account Number'],
  ['arcon_username', 'Arcon Username'],
  ['premier_group_member', 'Premier Group Member'],
  ['is_mta', 'MTA'],
  ['product_line', 'Product Line'],
  ['speciality', 'Speciality'],
  ['online_store', 'Online Store'],
  ['orders_email', 'Orders Email'],
  ['rush_order_email', 'Rush Order Email'],
  ['artwork_email', 'Artwork Email'],
  ['rush_art_email', 'Rush Art Email'],
  ['virtuals_email', 'Virtuals Email'],
  ['samples_email', 'Samples Email'],
  ['spec_sample_email', 'Spec Sample Email'],
  ['customer_service_email', 'Customer Service Email'],
  ['additional_information', 'Additional Information'],
] as const

/** Only the fields that have a value. An unchecked box counts as empty. */
export function filledAccountFields(customer: Record<string, unknown>): { label: string; value: string }[] {
  return FIELDS.flatMap(([key, label]) => {
    const raw = customer[key]
    const value = raw === true ? 'Yes' : typeof raw === 'string' ? raw.trim() : ''
    return value ? [{ label, value }] : []
  })
}
