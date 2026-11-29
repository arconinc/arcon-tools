import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/layout/PageHeader'
import { HatMockupAssistant } from '@/components/mockups/HatMockupAssistant'
import { requireUser } from '@/lib/crm/require-user'
import { isRealismConfigured } from '@/lib/hat-mockup/realism'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadConcept } from '@/lib/hat-concepts/server'

type Props = { searchParams: Promise<{ customer_id?: string; concept_id?: string; duplicate_from?: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function HatMockupsPage({ searchParams }: Props) {
  const user = await requireUser()
  if (!user) notFound()

  const { customer_id, concept_id, duplicate_from } = await searchParams
  const sourceConceptId = concept_id && UUID.test(concept_id) ? concept_id : duplicate_from && UUID.test(duplicate_from) ? duplicate_from : null
  const concept = sourceConceptId ? await loadConcept(sourceConceptId) : null
  const effectiveCustomerId = concept?.customer_id ?? customer_id
  let customer: { id: string; name: string } | null = null
  if (effectiveCustomerId && UUID.test(effectiveCustomerId)) {
    const { data } = await createAdminClient().from('crm_customers').select('id, name').eq('id', effectiveCustomerId).maybeSingle()
    customer = data ?? null
  }

  const snapshot = concept?.version.catalog_snapshot as {
    style?: { id?: string }
    color?: { id?: string }
  } | undefined
  const requirements = concept?.version.requirements as {
    occasion?: string | null
    quantity?: number | null
    budget_target_dollars?: number | null
  } | undefined
  const rendered = Array.isArray(concept?.version.rendered_views) ? concept.version.rendered_views[0] as { image_url?: string } | undefined : undefined
  const decorations = concept?.decorations.map((decoration: {
    artwork_id: string | null
    location: 'front' | 'left' | 'right' | 'back'
    method: string
    placement: { height_in?: number | null; offset_y_in?: number | null }
    production_notes: string | null
  }) => ({
    artworkId: decoration.artwork_id,
    location: decoration.location,
    method: decoration.method,
    heightIn: decoration.placement?.height_in ?? null,
    offsetYIn: decoration.placement?.offset_y_in ?? null,
    notes: decoration.production_notes,
  })) ?? []
  const primary = decorations[0]
  const initialConcept = concept ? {
    id: duplicate_from ? null : concept.id,
    title: duplicate_from ? `${concept.title} copy` : concept.title,
    imageUrl: rendered?.image_url ?? null,
    selection: {
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? null,
      styleId: snapshot?.style?.id ?? null,
      colorId: snapshot?.color?.id ?? null,
      artworkId: primary?.artworkId ?? null,
      method: primary?.method ?? null,
      heightIn: primary?.heightIn ?? null,
      offsetYIn: primary?.offsetYIn ?? null,
      occasion: requirements?.occasion ?? null,
      quantity: requirements?.quantity ?? null,
      budgetTarget: requirements?.budget_target_dollars ?? null,
      decorations,
    },
  } : null

  return (
    <>
      <PageHeader title="Hat Concepts" subtitle="Shape a Richardson concept by conversation, refine it, then share it from the CRM" bg="/marketing_bg.png" />
      <HatMockupAssistant initialCustomer={customer} initialConcept={initialConcept} realismEnabled={isRealismConfigured()} />
    </>
  )
}
