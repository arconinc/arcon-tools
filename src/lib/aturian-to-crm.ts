import type { AturianCustomerQueueEntry } from '@/types'

/** Aturian "Commissioned Client" options differ from the CRM's; map the closest match. */
export function mapAturianCommissionedClient(value: string | null | undefined): string {
  switch (value) {
    case 'Standard': return 'Standard'
    case 'Standard with Split': return 'Standard with Split'
    case 'Non-Credit card store': return 'Standard Non Credit Card Store'
    case 'Credit Card Store': return 'Standard' // ponytail: no CRM equivalent, Standard is closest
    default: return ''
  }
}

/** Prefill values for the CRM "New Customer" form from an Aturian customer queue entry. */
export function queueEntryToCreateForm(e: AturianCustomerQueueEntry) {
  return {
    name: e.company_name ?? '',
    client_status: 'Active', // already approved in Aturian
    assigned_to: e.assigned_to ?? '',
    phone: e.phone ?? '',
    website: e.website ?? '',
    commissioned_client: mapAturianCommissionedClient(e.commissioned_client),
    tax_exempt: e.tax_exempt ? 'yes' : 'no',
    billing_address1: e.address1 ?? '',
    billing_address2: e.address2 ?? '',
    billing_city: e.city ?? '',
    billing_state: e.state ?? '',
    billing_zip: e.zip ?? '',
    orderer_first_name: e.orderer_first_name ?? '',
    orderer_last_name: e.orderer_last_name ?? '',
    orderer_email: e.orderer_email ?? '',
    ap_first_name: e.ap_first_name ?? '',
    ap_last_name: e.ap_last_name ?? '',
    ap_email: e.ap_email ?? '',
  }
}
