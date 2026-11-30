// Pure parsing for the two Richardson files an admin uploads. No pricing is read.

export type Row = (string | number | null | undefined)[]
export type CatalogStyle = { styleNumber: string; name: string; profile: 'low' | 'mid' | 'high' | null }
export type SizeStock = { sku: string; size: string; oregon: number; texas: number; next_oregon: string | null; next_texas: string | null }
export type StockColor = { styleNumber: string; code: string; name: string; phaseout: boolean; stock: SizeStock[] }

/** Richardson's decorated-order minimum, from their decoration sheet. */
export const DECORATED_MINIMUM = 48

const cell = (v: unknown) => String(v ?? '').trim()
const count = (v: unknown) => Number(cell(v).replace(/,/g, '')) || 0

function headerIndex(rows: Row[], names: string[]): number[] {
  const header = (rows[0] ?? []).map((v) => cell(v).toLowerCase())
  return names.map((name) => {
    const index = header.indexOf(name.toLowerCase())
    if (index < 0) throw new Error(`The file is missing a "${name}" column`)
    return index
  })
}

/** Beanies, headbands and knit hats aren't offered in the designer. */
export const isCapStyle = (name: string) => !/beanie|knit|headband|scarf|sock|belt/i.test(name)

export function detectProfile(name: string): CatalogStyle['profile'] {
  if (/\blow[ -]?pro/i.test(name)) return 'low'
  if (/\bmid[ -]?pro/i.test(name)) return 'mid'
  if (/\b(hi|high|full)[ -]?pro/i.test(name)) return 'high'
  return null
}

/** The style list spreadsheet: columns "Style" and "Name". */
export function parseStyleRows(rows: Row[]): CatalogStyle[] {
  const [style, name] = headerIndex(rows, ['Style', 'Name'])
  const styles = new Map<string, CatalogStyle>()
  for (const row of rows.slice(1)) {
    const styleNumber = cell(row[style]).toUpperCase()
    const title = cell(row[name])
    if (!styleNumber || !title || !isCapStyle(title)) continue
    styles.set(styleNumber, { styleNumber, name: title, profile: detectProfile(title) })
  }
  return [...styles.values()]
}

const SIZE_TAIL = /\s+(OSFM|OSFA|MD-LG|XS-SM|SM-MD|LG-XL|SM\/MD|LG\/XL|L\/XL|XS|S|SM|M|L|XL|2XL|3XL|Small|Medium|Large|X-Large|Adj|R-Flex|Snapback|Knit|[678](\s\d\/\d)?)$/i

/** "112 Combination Black/Grey MD-LG" → color "Combination Black/Grey", size "MD-LG". */
export function splitDescription(description: string): { color: string; size: string } {
  // The first word repeats the style, sometimes under another code (112PL is written "112+").
  let color = description.trim().replace(/^\S+\s+/, '')
  const size: string[] = []
  for (let match = SIZE_TAIL.exec(color); match; match = SIZE_TAIL.exec(color)) {
    size.unshift(match[1])
    color = color.slice(0, match.index)
  }
  return { color: color.trim(), size: size.join(' ') }
}

/** The stock inventory file, rolled up from SKUs to style + color. `CO` styles are closeout colors of the base style. */
export function parseStockRows(rows: Row[]): StockColor[] {
  const [style, sku, description, oregon, texas] = headerIndex(rows, ['Style', 'SKU', 'Description', 'Oregon DC', 'Texas DC'])
  const colors = new Map<string, StockColor>()
  for (const row of rows.slice(1)) {
    const raw = cell(row[style]).toUpperCase()
    if (!raw) continue
    const closeout = raw.length > 2 && raw.endsWith('CO')
    const styleNumber = closeout ? raw.slice(0, -2) : raw
    const { color, size } = splitDescription(cell(row[description]))
    if (!color) continue
    const code = color.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    // Each warehouse column is followed by its own "Next Avail" column.
    const nextOregon = cell(row[oregon + 1])
    const nextTexas = cell(row[texas + 1])
    const phaseout = closeout || /phaseout/i.test(nextOregon + nextTexas)
    const date = (v: string) => (/^(n\/a|phaseout)?$/i.test(v) ? null : v)
    const key = `${styleNumber}|${code}`
    const entry = colors.get(key) ?? { styleNumber, code, name: color, phaseout: false, stock: [] }
    entry.phaseout ||= phaseout
    entry.stock.push({ sku: cell(row[sku]), size, oregon: count(row[oregon]), texas: count(row[texas]), next_oregon: date(nextOregon), next_texas: date(nextTexas) })
    colors.set(key, entry)
  }
  return [...colors.values()]
}

export function summarizeStock(stock: SizeStock[] | null | undefined) {
  const sizes = stock ?? []
  const oregon = sizes.reduce((sum, s) => sum + s.oregon, 0)
  const texas = sizes.reduce((sum, s) => sum + s.texas, 0)
  const dates = sizes.flatMap((s) => [s.next_oregon, s.next_texas]).filter((d): d is string => !!d)
  dates.sort((a, b) => Date.parse(a) - Date.parse(b))
  return { oregon, texas, total: oregon + texas, nextAvailable: dates[0] ?? null }
}

export function stockStatus(total: number): 'available' | 'limited' | 'unavailable' {
  return total <= 0 ? 'unavailable' : total < DECORATED_MINIMUM ? 'limited' : 'available'
}

/** Guards against uploading a partial or wrong file and wiping the catalog. */
export const missingTooMuch = (active: number, stillPresent: number) => active > 0 && stillPresent < active / 2

// Canto writes a few styles differently from the price list.
const IMAGE_STYLE_ALIASES: Record<string, string> = { '112+': '112PL' }

/** "258_Black-White_FINAL.jpg" → style "258", color "Black-White". Only the angled FINAL shots count. */
export function parseImageName(filename: string): { styleNumber: string; color: string } | null {
  const match = /^([^_]+)_(.+)_FINAL(\s*\(\d+\))?\.(jpe?g|png|webp)$/i.exec(filename.trim())
  if (!match) return null
  const styleNumber = match[1].toUpperCase()
  return { styleNumber: IMAGE_STYLE_ALIASES[styleNumber] ?? styleNumber, color: match[2] }
}

const colorKey = (name: string) => name.toLowerCase().replace(/gray/g, 'grey').replace(/[^a-z0-9]/g, '')
const KIND = /^(solid|combination|split|tri|alternate|standard)[\s-]+/i

/**
 * The one color a filename means, or null when none or several fit. Tries the full
 * name first, then without the "Solid"/"Split" prefix and the rope wording, which
 * filenames often leave out. A wrong picture is worse than asking the admin.
 */
export function matchImageColor<T extends { name: string }>(fileColor: string, colors: T[]): T | null {
  const loose = (name: string) => colorKey(name.replace(KIND, '').replace(/\s+w\/\s+/i, ' ').replace(/\brope\b/gi, ''))
  for (const key of [colorKey, loose]) {
    const hits = colors.filter((c) => key(c.name) === key(fileColor))
    if (hits.length) return hits.length === 1 ? hits[0] : null
  }
  return null
}

// Swatch colors are approximations from the color name, for the picker and contrast ranking.
const HEX: [RegExp, string][] = [
  [/columbia|carolina|light blue/, '#9bcbeb'], [/navy/, '#1f2a44'], [/royal/, '#1d4f9c'], [/smoke blue|slate blue/, '#6d8aa0'], [/blue|cyan/, '#2f6db5'],
  [/charcoal|asphalt/, '#4a4a4c'], [/graphite|gunmetal|quarry/, '#5b5e63'], [/(heather|light) gr[ae]y|silver/, '#c4c6c8'], [/gr[ae]y/, '#8d9093'],
  [/black/, '#111111'], [/white/, '#ffffff'], [/cream|birch|ivory|stone/, '#e8e0cd'], [/khaki|\btan\b|sand|driftwood|wheat|biscuit/, '#bfa77f'],
  [/brown|chocolate|coffee|caramel/, '#5a3d2b'], [/maroon|burgundy|cardinal/, '#6e1f2e'], [/hot pink/, '#e8458b'], [/pink/, '#eca8bd'],
  [/red/, '#b5202e'], [/orange/, '#e8651f'], [/gold|yellow|amber|mustard/, '#e9b32a'], [/dark (green|loden)|forest|spruce/, '#1e4a34'],
  [/loden|olive|moss|army/, '#5d6140'], [/kelly/, '#1b8a4b'], [/green|teal/, '#2e7d62'], [/purple/, '#55357d'], [/camo|realtree|kryptek|multicam|mossy/, '#6b6a4d'],
]

export function swatchHex(colorName: string): { hex: string | null; hexSecondary: string | null } {
  const parts = colorName
    .toLowerCase()
    .replace(/^(solid|combination|split|tri|alternate|standard|heather(?= ))\s+/, '')
    .split(/\/|\s+w\/\s+|-/)
  const find = (part?: string) => (part ? (HEX.find(([re]) => re.test(part))?.[1] ?? null) : null)
  return { hex: find(parts[0]), hexSecondary: find(parts[1]) }
}
