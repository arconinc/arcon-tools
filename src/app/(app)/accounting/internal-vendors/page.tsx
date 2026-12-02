import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/layout/PageHeader'
import { getVendorAccess } from '@/lib/internal-vendors/access'
import InternalVendors from './InternalVendors'

export default async function InternalVendorsPage() {
  const access = await getVendorAccess()
  if (!access) redirect('/access-denied')
  return (
    <div style={{ width: '100%' }}>
      <PageHeader title="Internal Vendors" subtitle="Logins for bank, credit card, internet and other non-sales vendors" />
      <InternalVendors superAdmin={access.superAdmin} />
    </div>
  )
}
