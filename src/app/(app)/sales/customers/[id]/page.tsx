'use client'

import { useParams, useRouter } from 'next/navigation'
import { CustomerDetailView } from '@/components/crm/customer/CustomerDetailView'

// Direct links (and /new) land here. The list opens the same detail in a modal.
export default function CustomerPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  return <CustomerDetailView id={id} onClose={() => router.push('/sales/customers')} />
}
