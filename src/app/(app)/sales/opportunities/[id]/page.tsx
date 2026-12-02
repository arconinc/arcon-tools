'use client'

import { useParams, useRouter } from 'next/navigation'
import { OpportunityDetail } from '@/components/crm/opportunity/OpportunityDetail'
import { NewOpportunityForm } from '@/components/crm/opportunity/NewOpportunityForm'

// Direct links (notifications, bookmarks) still land here. The list opens the same detail in a modal.
export default function OpportunityPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  if (id === 'new') return <NewOpportunityForm />
  return <OpportunityDetail id={id} onClose={() => router.push('/sales/opportunities')} />
}
