'use client'

import { useParams, useRouter } from 'next/navigation'
import { SupplierDetailView } from '@/components/crm/supplier/SupplierDetailView'

// Direct links (and /new) land here. The list opens the same detail in a modal.
export default function SupplierPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  return <SupplierDetailView id={id} onClose={() => router.push('/sales/suppliers')} />
}
