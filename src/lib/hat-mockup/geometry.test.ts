import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { computeGeometry, contrastRatio, geometriesAgree, isPlausible, mergeGeometry } from './geometry'

const blankWhite = () => sharp({ create: { width: 400, height: 400, channels: 3, background: '#ffffff' } }).jpeg().toBuffer()

describe('computeGeometry', () => {
  it('falls back to standard framing when nothing can be measured', async () => {
    const white = await blankWhite()
    const g = await computeGeometry(white, 'mid')
    expect(isPlausible(g)).toBe(true)
    expect(g.confidence).toBe(0)
    expect(mergeGeometry(g, null).needs_review).toBe(true)
  })

  it('agrees with itself', async () => {
    const g = await computeGeometry(await blankWhite(), 'mid')
    expect(geometriesAgree(g, g)).toBe(true)
  })
})

describe('contrastRatio', () => {
  it('ranks white on navy above white on cream', () => {
    expect(contrastRatio('#ffffff', '#333e59')).toBeGreaterThan(contrastRatio('#ffffff', '#dfd5c7'))
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
  })
})
