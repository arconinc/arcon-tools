'use client'

import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { ContactDetailView } from '@/components/crm/contact/ContactDetailView'

// Direct links (and /new) land here. The list opens the same detail in a modal.
export default function ContactPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  return (
    <ContactDetailView
      id={id}
      onClose={() => router.push('/sales/contacts')}
      prefill={{ customer_id: searchParams?.get('customer_id'), vendor_id: searchParams?.get('vendor_id') }}
    />
  )
}
