import { describe, expect, it } from 'vitest'
import { designKey, placeDecoration } from './decorations'

const back = { location: 'back' as const, artworkId: 'a', method: 'printing' }

describe('placeDecoration', () => {
  it('keeps index 0 for the front when a back is added first', () => {
    const list = placeDecoration([], back, 0)
    expect(list.map((d) => d.location)).toEqual(['front', 'back'])
    const withFront = placeDecoration(list, { location: 'front', artworkId: 'f', method: 'embroidery' }, 2)
    expect(withFront.map((d) => d.artworkId)).toEqual(['f', 'a'])
  })

  it('replaces the same location instead of duplicating it', () => {
    const list = placeDecoration(placeDecoration([], back, 1), { ...back, artworkId: 'b' }, 0)
    expect(list.map((d) => d.artworkId)).toEqual([null, 'b'])
  })

  it('rejects a fifth decoration', () => {
    const full = [{ location: 'front' as const }, back, { location: 'left' as const }, { location: 'right' as const }]
    expect(() => placeDecoration(full, back, 4)).not.toThrow() // same location replaces
    expect(() => placeDecoration([full[0], back, back, back], { location: 'left' }, 0)).toThrow('at most four')
  })
})

describe('designKey', () => {
  it('changes on edits and ignores empty-string vs null', () => {
    const base = { colorId: 'c', decorations: [back] }
    expect(designKey({ ...base, occasion: '' })).toBe(designKey(base))
    expect(designKey({ ...base, quantity: 48 })).not.toBe(designKey(base))
    expect(designKey({ ...base, decorations: [{ ...back, notes: 'x' }] })).not.toBe(designKey(base))
  })
})
