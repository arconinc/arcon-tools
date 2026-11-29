import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { badRequest, fail, notFound, ok, serverError } from '@/lib/api/respond'
import { sendNotificationEmail } from '@/lib/notifications/email'
import { requireMockupUser } from '@/lib/hat-mockup/guard'
import { isUuid } from '@/lib/hat-mockup/request'
import { defaultConceptEmail, renderConceptEmailHtml } from '@/lib/hat-concepts/email'
import { loadConcept } from '@/lib/hat-concepts/server'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function snapshot(value: unknown) {
  return (value && typeof value === 'object' ? value : {}) as {
    style?: { style_number?: string; name?: string }
    color?: { name?: string }
  }
}

function renderedUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const url = (item as { image_url?: unknown }).image_url
    return typeof url === 'string' && /^https:\/\//.test(url) ? [url] : []
  })
}

export async function GET(req: NextRequest) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const conceptId = req.nextUrl.searchParams.get('concept_id')
  if (!isUuid(conceptId)) return badRequest('concept_id required')
  const concept = await loadConcept(conceptId)
  if (!concept) return notFound('Concept not found')
  const db = createAdminClient()
  const [{ data: customer }, { data: contacts }, { data: previousEmail }] = await Promise.all([
    db.from('crm_customers').select('id, name').eq('id', concept.customer_id).maybeSingle(),
    db.from('crm_contacts').select('id, first_name, last_name, title, email').eq('customer_id', concept.customer_id).is('deleted_at', null).not('email', 'is', null).order('last_name'),
    db.from('hat_concept_emails').select('id, contact_id, status, recipient, subject, body_text, error, attempt_count').eq('concept_version_id', concept.version.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (!customer) return notFound('Customer not found')
  const first = contacts?.[0]
  const snap = snapshot(concept.version.catalog_snapshot)
  const requirements = (concept.version.requirements ?? {}) as { quantity?: number | null }
  const decorations = concept.decorations.map((d: { location: string; method: string }) => ({ location: d.location, method: d.method }))
  const message = defaultConceptEmail({
    contactName: first ? first.first_name : null,
    company: customer.name,
    style: [snap.style?.style_number, snap.style?.name].filter(Boolean).join(' '),
    color: snap.color?.name ?? 'selected color',
    quantity: requirements.quantity,
    decorations,
  })
  return ok({
    concept_id: concept.id,
    version_id: concept.version.id,
    version: concept.version.version,
    company: customer.name,
    contacts: contacts ?? [],
    recipient: previousEmail?.status === 'failed' ? previousEmail.recipient : first?.email ?? '',
    subject: previousEmail?.status === 'failed' ? previousEmail.subject : message.subject,
    body: previousEmail?.status === 'failed' ? previousEmail.body_text : message.body,
    contact_id: previousEmail?.status === 'failed' ? previousEmail.contact_id : first?.id ?? null,
    email_status: previousEmail?.status ?? null,
    email_error: previousEmail?.status === 'failed' ? previousEmail.error : null,
    image_urls: renderedUrls(concept.version.rendered_views),
  })
}

export async function POST(req: NextRequest) {
  const guard = await requireMockupUser()
  if (guard.res) return guard.res
  const body = await req.json().catch(() => ({}))
  if (body.confirm !== true) return badRequest('Review the email and confirm before sending')
  if (!isUuid(body.version_id)) return badRequest('version_id required')
  const recipient = typeof body.recipient === 'string' ? body.recipient.trim().toLowerCase() : ''
  const subject = typeof body.subject === 'string' ? body.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : ''
  const bodyText = typeof body.body === 'string' ? body.body.trim().slice(0, 10_000) : ''
  if (!EMAIL.test(recipient)) return badRequest('Enter a valid recipient email')
  if (!subject || !bodyText) return badRequest('Subject and message are required')

  const db = createAdminClient()
  const { data: version } = await db.from('hat_concept_versions').select('*').eq('id', body.version_id).maybeSingle()
  if (!version) return notFound('Concept version not found')
  const concept = await loadConcept(version.concept_id)
  if (!concept || concept.version.id !== version.id) return badRequest('Only the current concept version can be emailed')
  const { data: customer } = await db.from('crm_customers').select('id, name').eq('id', concept.customer_id).maybeSingle()
  if (!customer) return notFound('Customer not found')

  let contactId: string | null = null
  if (isUuid(body.contact_id)) {
    const { data: contact } = await db.from('crm_contacts').select('id, customer_id, email').eq('id', body.contact_id).is('deleted_at', null).maybeSingle()
    if (!contact || contact.customer_id !== concept.customer_id) return badRequest('That contact belongs to a different customer')
    // Only log the contact when the email actually went to their address.
    contactId = contact.email?.trim().toLowerCase() === recipient ? contact.id : null
  }

  const snap = snapshot(version.catalog_snapshot)
  const decorations = concept.decorations.map((d: { location: string; method: string }) => ({ location: d.location, method: d.method }))
  const imageUrls = renderedUrls(version.rendered_views)
  const html = renderConceptEmailHtml({
    body: bodyText,
    company: customer.name,
    style: [snap.style?.style_number, snap.style?.name].filter(Boolean).join(' '),
    color: snap.color?.name ?? 'selected color',
    decorations,
    imageUrls,
  })

  const { data: existing } = await db
    .from('hat_concept_emails')
    .select('id, status, attempt_count')
    .eq('concept_version_id', version.id)
    .eq('recipient', recipient)
    .maybeSingle()
  if (existing?.status === 'sent') return fail(409, 'This concept version was already sent to that recipient')
  if (existing?.status === 'sending') return fail(409, 'That email is already being sent')

  let emailId = existing?.id ?? null
  if (emailId) {
    const { data: claimed, error } = await db.from('hat_concept_emails').update({
      status: 'sending', contact_id: contactId, subject, body_text: bodyText, body_html: html, image_urls: imageUrls,
      error: null, attempt_count: (existing?.attempt_count ?? 0) + 1, sent_by: guard.user.id, updated_at: new Date().toISOString(),
    }).eq('id', emailId).eq('status', 'failed').select('id').maybeSingle()
    if (error) return serverError(error.message)
    if (!claimed) return fail(409, 'That email retry was already claimed')
  } else {
    const { data: email, error } = await db.from('hat_concept_emails').insert({
      concept_version_id: version.id,
      customer_id: concept.customer_id,
      contact_id: contactId,
      status: 'sending',
      recipient,
      subject,
      body_text: bodyText,
      body_html: html,
      image_urls: imageUrls,
      attempt_count: 1,
      sent_by: guard.user.id,
    }).select('id').single()
    if (error || !email) return serverError(error?.message ?? 'Could not prepare email')
    emailId = email.id
  }

  // Replies go to the person actually signed in, even while impersonating.
  const { data: { user: authUser } } = await (await createClient()).auth.getUser()
  const result = await sendNotificationEmail({ to: recipient, subject, html, replyTo: authUser?.email })
  if (!result.ok) {
    await db.from('hat_concept_emails').update({ status: 'failed', error: result.error, updated_at: new Date().toISOString() }).eq('id', emailId)
    return fail(502, `Email failed: ${result.error}`)
  }

  const sentAt = new Date().toISOString()
  await Promise.all([
    db.from('hat_concept_emails').update({ status: 'sent', provider_id: result.id, sent_at: sentAt, updated_at: sentAt }).eq('id', emailId),
    db.from('hat_concepts').update({ status: 'email_sent', updated_by: guard.user.id, updated_at: sentAt }).eq('id', concept.id),
  ])
  return ok({ id: emailId, provider_id: result.id, sent_at: sentAt })
}
