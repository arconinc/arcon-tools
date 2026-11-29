import { describe, expect, it } from 'vitest'
import { defaultConceptEmail, renderConceptEmailHtml } from './email'

describe('hat concept email', () => {
  it('keeps pricing explicitly unconfirmed', () => {
    const draft = defaultConceptEmail({
      contactName: 'Sam',
      company: 'Varsity Properties',
      style: '112 Trucker',
      color: 'Black',
      quantity: 48,
      decorations: [{ location: 'front', method: 'embroidery' }],
    })
    expect(draft.body).toContain('Pricing and availability still need to be confirmed')
    expect(draft.body).toContain('48 hats')
  })

  it('escapes employee-edited text and concept data', () => {
    const html = renderConceptEmailHtml({
      body: 'Hello <script>alert(1)</script>',
      company: 'A & B',
      style: '112',
      color: 'Black',
      decorations: [{ location: 'front', method: 'embroidery' }],
      imageUrls: ['https://example.com/concept.jpg'],
    })
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('A &amp; B')
  })
})
