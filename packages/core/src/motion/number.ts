/**
 * Number formatting split into stable, animatable parts (for odometer-style "number flow").
 *
 * Each digit gets a key from its **place value** (`i0` = units, `i1` = tens…, `f0` = first
 * decimal), so when 999 becomes 1 000 the units/tens/hundreds keep their identity and only a
 * new thousands digit (and separator) enters. Works with any numbering system the locale
 * uses (Arabic-Indic, Persian, Devanagari…): digits are mapped back to 0–9 values.
 */
export interface NumberPart {
  key: string
  type: 'digit' | 'symbol'
  /** Glyph as displayed. */
  text: string
  /** 0–9 for digits. */
  digit?: number
}

const glyphCache = new Map<string, string[]>()
/** The ten digit glyphs of a locale's numbering system. */
export function digitGlyphs(locales?: string | string[], numberingSystem?: string): string[] {
  const id = `${String(locales)}|${numberingSystem ?? ''}`
  let g = glyphCache.get(id)
  if (!g) {
    const f = new Intl.NumberFormat(locales, { useGrouping: false, numberingSystem } as Intl.NumberFormatOptions)
    g = Array.from({ length: 10 }, (_, i) => f.format(i))
    glyphCache.set(id, g)
  }
  return g
}

export function numberParts(value: number, locales?: string | string[], options: Intl.NumberFormatOptions = {}): NumberPart[] {
  const fmt = new Intl.NumberFormat(locales, options)
  const raw = fmt.formatToParts(value)
  const glyphs = digitGlyphs(locales, fmt.resolvedOptions().numberingSystem)
  const intDigits = raw.filter((p) => p.type === 'integer').reduce((n, p) => n + Array.from(p.value).length, 0)
  const out: NumberPart[] = []
  let intSeen = 0
  let fracSeen = 0
  const counts: Record<string, number> = {}
  for (const p of raw) {
    if (p.type === 'integer' || p.type === 'fraction') {
      for (const ch of Array.from(p.value)) {
        const d = glyphs.indexOf(ch)
        const key = p.type === 'integer' ? `i${intDigits - 1 - intSeen++}` : `f${fracSeen++}`
        out.push(d >= 0 ? { key, type: 'digit', text: ch, digit: d } : { key, type: 'symbol', text: ch })
      }
    } else {
      // group separators are keyed by the integer place that follows them
      const base = p.type === 'group' ? `g${intDigits - intSeen}` : p.type
      counts[base] = (counts[base] ?? 0) + 1
      out.push({ key: counts[base] > 1 ? `${base}${counts[base]}` : base, type: 'symbol', text: p.value })
    }
  }
  return out
}

/** Hebrew / Arabic (incl. presentation forms) letters, plus the RLM and ALM marks. */
const STRONG_RTL = /[\u0590-\u05FF\u0600-\u065F\u066D-\u06EF\u06FA-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u061C\u200F]/
const isNumericPart = (p: NumberPart) => p.type === 'digit' || /^(g\d|decimal$|i\d|f\d)/.test(p.key)

/**
 * Parts in **visual left-to-right order**, for laying them out in a `direction: ltr` flex row.
 *
 * A row of separate glyph boxes doesn't get the Unicode bidi algorithm that plain text gets, and a
 * flex row in an RTL context would reverse the digits ("1,280" → "082,1"). Numbers read
 * left-to-right in every script, so the row is always LTR; when the formatted string carries
 * strong RTL characters (an Arabic unit, Arabic percent/minus marks) the runs are reordered as
 * bidi would order them — runs reversed, each digit run kept intact. Keys are untouched, so
 * enter/leave/move animations still track place values.
 */
export function visualNumberParts(parts: NumberPart[]): NumberPart[] {
  if (!parts.some((p) => STRONG_RTL.test(p.text))) return parts
  const runs: NumberPart[][] = []
  for (const p of parts) {
    const last = runs[runs.length - 1]
    if (last && isNumericPart(p) && isNumericPart(last[last.length - 1]!)) last.push(p)
    else runs.push([p])
  }
  return runs.reverse().flat()
}
