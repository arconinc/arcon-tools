import { describe, expect, it } from 'vitest'
import { mergePicked, parseSelection } from './request'

const CUSTOMER_ID = '11111111-1111-4111-8111-111111111111'
const ARTWORK_ID = '22222222-2222-4222-8222-222222222222'

describe('parseSelection', () => {
  it('keeps bounded requirements and multiple decorations', () => {
    expect(parseSelection({
      customerId: CUSTOMER_ID,
      occasion: 'Golf outing',
      quantity: 48,
      budgetTarget: 20,
      decorations: [
        { artworkId: ARTWORK_ID, location: 'front', method: 'embroidery', heightIn: 2, notes: 'Centered' },
        { artworkId: ARTWORK_ID, location: 'back', method: 'printing', notes: 'Above opening' },
      ],
    })).toMatchObject({
      customerId: CUSTOMER_ID,
      occasion: 'Golf outing',
      quantity: 48,
      budgetTarget: 20,
      decorations: [
        { artworkId: ARTWORK_ID, location: 'front', method: 'embroidery', heightIn: 2, notes: 'Centered' },
        { artworkId: ARTWORK_ID, location: 'back', method: 'printing', notes: 'Above opening' },
      ],
    })
  })

  it('drops unknown methods and unsafe numeric values', () => {
    const parsed = parseSelection({
      quantity: -4,
      budgetTarget: Number.POSITIVE_INFINITY,
      decorations: [{ artworkId: ARTWORK_ID, location: 'inside', method: 'flat' }],
    })
    expect(parsed.quantity).toBeUndefined()
    expect(parsed.budgetTarget).toBeUndefined()
    expect(parsed.decorations).toEqual([{ artworkId: ARTWORK_ID, location: 'front', method: null, heightIn: null, offsetYIn: null, notes: null }])
  })
})

describe('mergePicked', () => {
  it('keeps an emptied requirement empty and does not invent unset ones', () => {
    const merged = mergePicked({ quantity: 48, occasion: 'Golf' }, parseSelection({ occasion: 'Golf', quantity: null }))
    expect(merged).toEqual({ quantity: null, occasion: 'Golf' })
  })
})
