import { describe, expect, it } from 'vitest'
import { missingTooMuch, parseStockRows, parseStyleRows, splitDescription, stockStatus, summarizeStock, swatchHex, matchImageColor, parseImageName } from './richardson'

// Made-up rows only. The real Richardson files never go in git.
const HEADER = ['Style', 'SKU', 'Description', 'UPC', 'Oregon DC', 'Next Avail', 'Texas DC', 'Next Avail']

describe('parseStyleRows', () => {
  it('keeps caps, skips beanies and reads the profile', () => {
    const styles = parseStyleRows([['Style', 'Name'], ['900', 'Low Pro Trucker'], ['901', 'Pom Beanie'], ['', 'Visor']])
    expect(styles).toEqual([{ styleNumber: '900', name: 'Low Pro Trucker', profile: 'low' }])
  })

  it('rejects a file without the expected columns', () => {
    expect(() => parseStyleRows([['Model', 'Title']])).toThrow('Style')
  })
})

describe('splitDescription', () => {
  it('separates the color from every size style', () => {
    expect(splitDescription('900 Combination Black/Grey MD-LG')).toEqual({ color: 'Combination Black/Grey', size: 'MD-LG' })
    expect(splitDescription('900+ Solid Black R-Flex Adj')).toEqual({ color: 'Solid Black', size: 'R-Flex Adj' })
    expect(splitDescription('900 Black w/ White Rope Adj')).toEqual({ color: 'Black w/ White Rope', size: 'Adj' })
    expect(splitDescription('900 Solid Black 7 1/8')).toEqual({ color: 'Solid Black', size: '7 1/8' })
  })
})

describe('parseStockRows', () => {
  it('rolls sizes up to a color and folds closeout codes into the base style', () => {
    const colors = parseStockRows([
      HEADER,
      ['900', 'a', '900 Solid Navy SM-MD', '', '1,200', 'N/A', '5', '1/15/2027'],
      ['900', 'b', '900 Solid Navy LG-XL', '', '0', '12/1/2026', '0', 'N/A'],
      ['900CO', 'c', '900 Solid Teal OSFM', '', '3', 'PHASEOUT', '0', 'PHASEOUT'],
    ])
    expect(colors.map((c) => [c.styleNumber, c.name, c.phaseout, c.stock.length])).toEqual([
      ['900', 'Solid Navy', false, 2],
      ['900', 'Solid Teal', true, 1],
    ])
    expect(summarizeStock(colors[0].stock)).toEqual({ oregon: 1200, texas: 5, total: 1205, nextAvailable: '12/1/2026' })
  })
})

describe('stock rules', () => {
  it('grades stock against the decorated minimum', () => {
    expect([stockStatus(0), stockStatus(47), stockStatus(48)]).toEqual(['unavailable', 'limited', 'available'])
  })

  it('refuses a file that would drop more than half the catalog', () => {
    expect(missingTooMuch(100, 49)).toBe(true)
    expect(missingTooMuch(100, 50)).toBe(false)
    expect(missingTooMuch(0, 0)).toBe(false)
  })

  it('guesses swatches from the color name', () => {
    expect(swatchHex('Combination Black/White')).toEqual({ hex: '#111111', hexSecondary: '#ffffff' })
    expect(swatchHex('Solid Zebra')).toEqual({ hex: null, hexSecondary: null })
  })
})

describe('hat image filenames', () => {
  const colors = ['Solid Columbia Blue', 'Combination Light Grey/Gunmetal', 'Black/White', 'Black w/ White Rope', 'Light Gray w/ Black Rope', 'Solid Navy', 'Split Navy'].map((name) => ({ name }))
  const match = (file: string) => matchImageColor(file, colors)?.name ?? null

  it('reads style and color from a FINAL filename only', () => {
    expect(parseImageName('112+_Black-White_FINAL (1).jpg')).toEqual({ styleNumber: '112PL', color: 'Black-White' })
    expect(parseImageName('r55_ColumbiaBlue_FINAL.jpg')).toEqual({ styleNumber: 'R55', color: 'ColumbiaBlue' })
    expect(parseImageName('112_Black_FRONT.jpg')).toBeNull()
  })

  it('matches exact names first, then ignores prefix and rope wording', () => {
    expect(match('Combination-LightGrey-Gunmetal')).toBe('Combination Light Grey/Gunmetal')
    expect(match('ColumbiaBlue')).toBe('Solid Columbia Blue')
    expect(match('Black-White')).toBe('Black/White')
    expect(match('LightGrey-Black')).toBe('Light Gray w/ Black Rope')
  })

  it('refuses to guess between two colors', () => {
    expect(match('Navy')).toBeNull()
    expect(match('Purple')).toBeNull()
  })
})
