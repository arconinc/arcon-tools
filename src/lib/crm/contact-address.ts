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
