const METHOD_LABELS: Record<string, string> = {
  embroidery: 'Embroidery',
  printing: 'Printing',
  leather_patch: 'Leather patch',
  printed_patch: 'Printed patch',
}
const methodLabel = (method: string) => METHOD_LABELS[method] ?? method.replaceAll('_', ' ')

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const greetingFor = (name?: string | null) => (name ? `Hi ${name},` : 'Hello,')

/** Swaps the opening line for the new recipient. Leaves a message with no greeting line alone. */
export function withGreeting(body: string, name?: string | null): string {
  return body.replace(/^(Hi [^\n]*,|Hello,)/, () => greetingFor(name))
}

export function defaultConceptEmail(args: {
  contactName?: string | null
  company: string
  style: string
  color: string
  quantity?: number | null
  decorations: { location: string; method: string }[]
}) {
  const greeting = greetingFor(args.contactName)
  const quantity = args.quantity ? ` for ${args.quantity.toLocaleString()} hats` : ''
  const decorations = args.decorations.map((d) => `${methodLabel(d.method)} on the ${d.location}`).join(', ')
  return {
    subject: `${args.company} hat concept — ${args.style}`,
    body: `${greeting}\n\nI put together a ${args.style} concept in ${args.color}${quantity}. The concept shows ${decorations || 'the proposed decoration'}.\n\nThis is a concept for discussion, not a production proof. Pricing and availability still need to be confirmed. Reply with any changes you would like us to explore.\n\nThanks,\nArcon`,
  }
}

export function renderConceptEmailHtml(args: {
  body: string
  company: string
  style: string
  color: string
  decorations: { location: string; method: string }[]
  imageUrls: string[]
}) {
  const paragraphs = args.body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 18px;color:#374151;font-size:15px;line-height:1.65">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
  const decorationRows = args.decorations.map((d) => `
    <tr>
      <td style="padding:9px 12px;border-top:1px solid #f3e8ff;color:#6b7280;font-size:13px">${escapeHtml(d.location)}</td>
      <td style="padding:9px 12px;border-top:1px solid #f3e8ff;color:#111827;font-size:13px;font-weight:600">${escapeHtml(methodLabel(d.method))}</td>
    </tr>`).join('')
  const images = args.imageUrls.map((url, index) => `
    <img src="${escapeHtml(url)}" alt="Hat concept view ${index + 1}" width="520" style="display:block;width:100%;max-width:520px;height:auto;margin:0 auto 16px;border:1px solid #e5e7eb;border-radius:8px">`).join('')

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px;background:#f5f5f5">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
        <tr><td style="padding:22px 28px;background:#6b1e98;color:#fff;font-size:20px;font-weight:800">Arcon hat concept</td></tr>
        <tr><td style="padding:28px">${paragraphs}
          ${images}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;border:1px solid #f3e8ff;border-radius:8px;overflow:hidden">
            <tr><td colspan="2" style="padding:11px 12px;background:#faf5ff;color:#581c87;font-size:14px;font-weight:700">${escapeHtml(args.company)} · ${escapeHtml(args.style)} · ${escapeHtml(args.color)}</td></tr>
            ${decorationRows}
          </table>
          <p style="margin:22px 0 0;color:#6b7280;font-size:12px;line-height:1.5">Concept only. Final pricing, availability, decoration feasibility and production proof require confirmation.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
}
