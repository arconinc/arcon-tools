import type { CrmAddressType } from '@/types'

export const ADDRESS_TYPE_LABELS: Record<CrmAddressType, string> = {
  office: 'Office Location',
  home: 'Home Address',
}

export function addressHeading(type: string | null | undefined, fallback: string): string {
  return ADDRESS_TYPE_LABELS[type as CrmAddressType] ?? fallback
}

/** Filled-in values only, so blank address inputs never reach the insert. */
export function filledFields(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v),
  )
}

const ADDRESS_PARTS = ['address_type', 'address1', 'address2', 'city', 'state', 'zip', 'country']

/** True if either address slot has anything saved, so partial addresses still show. */
export function hasAnyAddress(contact: object): boolean {
  const values = contact as Record<string, unknown>
  return ['mailing', 'other'].some((slot) => ADDRESS_PARTS.some((part) => !!values[`${slot}_${part}`]))
}
