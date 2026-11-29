import { describe, expect, it } from 'vitest'
import { defaultConceptEmail, renderConceptEmailHtml, withGreeting } from './email'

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

  it('moves the greeting to the new recipient and leaves custom openings alone', () => {
    expect(withGreeting('Hi Sam,\n\nBody', 'Bob')).toBe('Hi Bob,\n\nBody')
    expect(withGreeting('Hi Sam,\n\nBody', null)).toBe('Hello,\n\nBody')
    expect(withGreeting('Morning all\n\nBody', 'Bob')).toBe('Morning all\n\nBody')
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
