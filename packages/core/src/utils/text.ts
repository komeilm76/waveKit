/** Up to two initials: "Ada Lovelace" → "AL", "plato" → "P", "  " → "". Unicode-aware. */
export function getInitials(name: string, max = 2): string {
  const words = name.trim().split(/[\s._-]+/u).filter(Boolean)
  if (!words.length) return ''
  const pick = words.length > max ? [words[0]!, words[words.length - 1]!] : words.slice(0, max)
  return pick.map((w) => Array.from(w)[0]!.toLocaleUpperCase()).join('')
}

/** Stable 32-bit FNV-1a hash — same input, same colour, across sessions and frameworks. */
export function hashString(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const NATIVE_DIGITS = /[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g
/**
 * Arabic-Indic (٠–٩), Persian (۰–۹) and full-width (０–９, what Chinese / Japanese / Korean input
 * methods type) digits → ASCII, so typed numbers parse in every locale.
 */
export const toAsciiDigits = (s: string): string => s.replace(NATIVE_DIGITS, (c) => String((c.charCodeAt(0) & 0xf) % 10))


/**
 * Reads a number the way people type it, in any locale. Returns `null` for empty or partial
 * input (`''`, `'-'`, `'.'`) and for text that is not a number.
 *  - Arabic-Indic / Persian / full-width digits, the Arabic decimal `٫` and group `٬` separators,
 *    full-width `．` `，` `－`, the Unicode minus `−`, and spaces (including no-break spaces) as
 *    group separators.
 *  - With both `,` and `.`, the last one is the decimal mark (`1,234.5`, `1.234,5`). A mark that
 *    appears more than once groups thousands (`1.000.000`, `1,000,000`).
 *  - A lone mark is decimal (`1,5`, `1.5`) — except with `integer`, where one followed by exactly
 *    three digits groups thousands (`1,000` → 1000), since a whole-number field has no decimals.
 */
export function parseNumberText(text: string, integer = false): number | null {
  let t = toAsciiDigits(text)
    .replace(/[\s\u066c']/g, '')
    .replace(/[\u066b\uff0e]/g, '.')
    .replace(/\uff0c/g, ',')
    .replace(/[\u2212\uff0d]/g, '-')
  if (t === '' || t === '-' || t === '.' || t === ',' || t === '-.' || t === '-,') return null
  const commas = t.split(',').length - 1
  const dots = t.split('.').length - 1
  let decimal: string | null = null
  if (commas && dots) decimal = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.'
  else if (commas === 1 || dots === 1) {
    const mark = commas ? ',' : '.'
    decimal = integer && /^-?\d{1,3}[.,]\d{3}$/.test(t) ? null : mark
  }
  const group = decimal === ',' ? '.' : decimal === '.' ? ',' : null
  if (group) t = t.split(group).join('')
  else if (!decimal) t = t.replace(/[.,]/g, '')
  if (decimal === ',') t = t.replace(',', '.')
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
