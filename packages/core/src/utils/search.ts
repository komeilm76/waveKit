/**
 * Human-friendly text matching for comboboxes, command palettes and filters.
 *
 *  - case- and accent-insensitive ("cafe" finds "Café", "zurich" finds "Zürich")
 *  - ranked: whole label > prefix > word prefix > substring
 *  - returns highlight ranges in the ORIGINAL label (safe with accents / combining marks), so
 *    the UI can bold exactly what matched
 */

/** Lower-case + strip diacritics. Keeps a map from normalised index → original index. */
export function normalizeText(input: string): { text: string; map: number[] } {
  let text = ''
  const map: number[] = []
  for (let i = 0; i < input.length; i++) {
    const base = input[i]!.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    for (let k = 0; k < base.length; k++) {
      text += base[k]
      map.push(i)
    }
  }
  return { text, map }
}

export interface TextMatch {
  /** Higher is better: 4 exact, 3 prefix, 2 word prefix, 1 substring. */
  score: number
  /** [start, end) ranges in the original string. */
  ranges: Array<[number, number]>
}

export function matchText(label: string, query: string): TextMatch | null {
  const q = normalizeText(query.trim()).text
  if (!q) return { score: 0, ranges: [] }
  const { text, map } = normalizeText(label)
  const at = text.indexOf(q)
  if (at < 0) return null
  // Prefer a match at a word boundary if there is one later in the string.
  let idx = at
  if (at > 0 && /[\p{L}\p{N}]/u.test(text[at - 1]!)) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u')
    const m = re.exec(text)
    if (m) idx = m.index + m[1]!.length
  }
  const wordStart = idx === 0 || !/[\p{L}\p{N}]/u.test(text[idx - 1]!)
  const score = text === q ? 4 : idx === 0 ? 3 : wordStart ? 2 : 1
  const start = map[idx]!
  const end = map[idx + q.length - 1]! + 1
  return { score, ranges: [[start, end]] }
}

/**
 * Filter + rank items by `getLabel(item)`. Stable for equal scores (keeps the caller's order,
 * which is usually meaningful: alphabetical, most-used…).
 */
export function filterByText<T>(items: readonly T[], query: string, getLabel: (item: T) => string): Array<{ item: T; index: number; match: TextMatch }> {
  const out: Array<{ item: T; index: number; match: TextMatch }> = []
  items.forEach((item, index) => {
    const match = matchText(getLabel(item), query)
    if (match) out.push({ item, index, match })
  })
  if (query.trim()) out.sort((a, b) => b.match.score - a.match.score || a.index - b.index)
  return out
}

/** Split a label into plain / highlighted segments for rendering. */
export function highlightSegments(label: string, ranges: Array<[number, number]>): Array<{ text: string; match: boolean }> {
  const segs: Array<{ text: string; match: boolean }> = []
  let pos = 0
  for (const [s, e] of [...ranges].sort((a, b) => a[0] - b[0])) {
    if (s > pos) segs.push({ text: label.slice(pos, s), match: false })
    if (e > s) segs.push({ text: label.slice(Math.max(s, pos), e), match: true })
    pos = Math.max(pos, e)
  }
  if (pos < label.length) segs.push({ text: label.slice(pos), match: false })
  return segs
}
