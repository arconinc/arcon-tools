// Canned follow-up task offered when an opportunity moves into a pipeline stage.
// Edit the copy here; the modal and the task payload both read from this file.

export type FollowUpContext = {
  oppName: string
  customerName?: string | null
  contactName?: string | null
  value?: number | null
}

export type StageFollowUp = { title: string; description: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function background(c: FollowUpContext, what: string) {
  const who = [c.customerName, c.contactName && `contact ${c.contactName}`].filter(Boolean).join(', ')
  const value = c.value != null ? ` Deal value: $${c.value.toLocaleString('en-US')}.` : ''
  return `<p>${esc(what)}${who ? ` Customer: ${esc(who)}.` : ''}${value}</p>`
}

const STAGE_COPY: Record<string, (c: FollowUpContext) => StageFollowUp> = {
  'Send Quote': (c) => ({
    title: `Send quote for ${c.oppName}`,
    description:
      background(c, 'This opportunity is at the Send Quote stage.') +
      '<p>Confirm the product, quantities, decoration and deadline with the customer, then build the quote and send it. ' +
      'Add the quote to the opportunity files, and move the opportunity to Follow Up on Quote once it has gone out.</p>',
  }),
  'Follow Up on Quote': (c) => ({
    title: `Follow up on quote for ${c.oppName}`,
    description:
      background(c, 'The quote for this opportunity has been sent and we are waiting on an answer.') +
      '<p>Reach out to the customer by phone or email. Ask if they have questions, if the pricing or timing works, and when they expect to decide. ' +
      'Log what you hear in a task comment. If they say yes, move the opportunity to Quote Accepted. If it is a no, mark it Lost with the reason.</p>',
  }),
  'Quote Accepted': (c) => ({
    title: `Confirm order details for ${c.oppName}`,
    description:
      background(c, 'The customer accepted the quote.') +
      '<p>Confirm final quantities, artwork approval, ship date and billing details in writing, then place the order. ' +
      'Make sure anyone who needs to produce or ship it knows the deadline.</p>',
  }),
  'Send Thank You Email': (c) => ({
    title: `Send thank you email for ${c.oppName}`,
    description:
      background(c, 'The order is moving and this opportunity is nearly done.') +
      '<p>Send the customer a short, personal thank you. Mention the order, tell them what to expect next, and ask if there is anything else they are planning. ' +
      'Once it is sent, mark the opportunity Won.</p>',
  }),
}

export function stageFollowUp(stage: string | null | undefined, ctx: FollowUpContext): StageFollowUp | null {
  return (stage && STAGE_COPY[stage]?.(ctx)) || null
}

// Default due date offset in days; stages not listed use a week.
const STAGE_DEFAULT_DAYS: Record<string, number> = { 'Send Quote': 2 }

// YYYY-MM-DD, a stage's default offset from now in the user's local time.
export function defaultFollowUpDate(stage?: string | null, from = new Date()) {
  const d = new Date(from)
  d.setDate(d.getDate() + ((stage && STAGE_DEFAULT_DAYS[stage]) || 7))
  return fmtDate(d)
}

function fmtDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
