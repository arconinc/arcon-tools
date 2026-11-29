// Pure helpers shared by the browser and the agent tools. Type-only imports on purpose.
import type { DecorationSelection, MockupSelection } from './service'

const MAX_DECORATIONS = 4

/** Richardson's decoration names. */
export const METHOD_LABELS: Record<string, string> = {
  embroidery: 'Direct Embroidery',
  leather_patch: 'Leather',
  printed_patch: 'Patch',
  printing: 'Transfer',
  applique: 'Applique',
}

/**
 * Adds or replaces one decoration. Index 0 is reserved for the front (the only
 * rendered view), so a side or back added first never gets overwritten by a render.
 */
export function placeDecoration(list: DecorationSelection[], entry: DecorationSelection, slot: number): DecorationSelection[] {
  const next = [...list]
  if (!next.length) next.push({ location: 'front', artworkId: null, method: null })
  if (entry.location === 'front') {
    next[0] = entry
    return next
  }
  const sameLocation = next.findIndex((d, i) => i > 0 && d.location === entry.location)
  const index = slot > 0 && slot < next.length ? slot : sameLocation > 0 ? sameLocation : next.length
  if (index >= MAX_DECORATIONS) throw new Error('A concept can have at most four decorations')
  next[index] = entry
  return next
}

/** Everything a saved version captures. Two equal keys mean there is nothing unsaved. */
export function designKey(sel: MockupSelection): string {
  return JSON.stringify([
    sel.customerId ?? null,
    sel.styleId ?? null,
    sel.colorId ?? null,
    sel.artworkId ?? null,
    sel.method ?? null,
    sel.heightIn ?? null,
    sel.offsetYIn ?? null,
    sel.occasion || null,
    sel.quantity ?? null,
    sel.budgetTarget ?? null,
    (sel.decorations ?? []).map((d) => [d.artworkId ?? null, d.location, d.method ?? null, d.heightIn ?? null, d.offsetYIn ?? null, d.notes || null]),
  ])
}
