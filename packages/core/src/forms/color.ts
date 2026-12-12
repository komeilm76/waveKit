/**
 * Colour values for colour pickers and inputs: parse the common CSS notations, convert between RGB,
 * HSV (the picker's square: saturation × brightness, and the hue slider) and HSL, and format back.
 *
 * Channels are 0–1 (RGB, saturation, value, lightness, alpha); hue is 0–360 degrees. Named colours
 * and other CSS functions (`oklch()`, `color-mix()`) need a browser to resolve: see `resolveCssColor`
 * in the adapters.
 */
import { clamp } from '../utils/math.ts'
import type { Rgb } from '../tokens/color.ts'

export interface Rgba extends Rgb {
  /** Alpha 0–1. */
  a: number
}
export interface Hsva {
  /** Hue 0–360. */
  h: number
  /** Saturation 0–1. */
  s: number
  /** Value (brightness) 0–1. */
  v: number
  a: number
}
export interface Hsla {
  h: number
  s: number
  l: number
  a: number
}
export type ColorFormat = 'hex' | 'rgb' | 'hsl'

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))
/** A channel: `128` (of 255) or `50%`. */
function channel(s: string, max: number): number {
  const t = s.trim()
  const v = t.endsWith('%') ? num(t.slice(0, -1)) / 100 : num(t) / max
  return clamp(v, 0, 1)
}
/** An alpha: `0.5` or `50%`. */
function alphaOf(s: string | undefined): number {
  if (s === undefined) return 1
  const t = s.trim()
  return clamp(t.endsWith('%') ? num(t.slice(0, -1)) / 100 : num(t), 0, 1)
}
/** A hue: `120`, `120deg`, `0.5turn`, `3.14rad`, `200grad`. */
function hueOf(s: string): number {
  const m = /^(-?[\d.]+(?:e-?\d+)?)(deg|turn|rad|grad)?$/i.exec(s.trim())
  if (!m) return NaN
  const v = Number(m[1])
  const unit = (m[2] ?? 'deg').toLowerCase()
  const deg = unit === 'turn' ? v * 360 : unit === 'rad' ? (v * 180) / Math.PI : unit === 'grad' ? v * 0.9 : v
  return ((deg % 360) + 360) % 360
}
/** The arguments of `fn(...)`, comma- or space-separated with an optional `/ alpha`. */
function args(body: string): { parts: string[]; alpha?: string } | null {
  const [main, alpha, extra] = body.split('/')
  if (extra !== undefined || main === undefined) return null
  const parts = main.includes(',') ? main.split(',') : main.trim().split(/\s+/)
  // the legacy comma syntax carries alpha as a fourth argument
  if (parts.length === 4 && alpha === undefined) return { parts: parts.slice(0, 3), alpha: parts[3] }
  return parts.length === 3 ? { parts, alpha } : null
}

/**
 * Parse `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` (the `#` optional), `rgb()` / `rgba()`, `hsl()` /
 * `hsla()` (comma or space syntax, `/ alpha`, percentages, angle units) and `transparent`.
 * Returns `null` for anything else.
 */
export function parseColor(input: string | null | undefined): Rgba | null {
  if (!input) return null
  const s = input.trim().toLowerCase()
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)
  if (hex) {
    let h = hex[1]!
    if (h.length <= 4) h = [...h].map((c) => c + c).join('')
    const at = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
    return { r: at(0), g: at(2), b: at(4), a: h.length === 8 ? at(6) : 1 }
  }
  const fn = /^(rgba?|hsla?)\((.*)\)$/.exec(s)
  if (!fn) return null
  const a = args(fn[2]!)
  if (!a) return null
  const alpha = alphaOf(a.alpha)
  if (fn[1]!.startsWith('rgb')) {
    const [r, g, b] = a.parts.map((p) => channel(p, 255)) as [number, number, number]
    return [r, g, b, alpha].some(Number.isNaN) ? null : { r, g, b, a: alpha }
  }
  const h = hueOf(a.parts[0]!)
  const sat = channel(a.parts[1]!, 100)
  const l = channel(a.parts[2]!, 100)
  return [h, sat, l, alpha].some(Number.isNaN) ? null : hslToRgb({ h, s: sat, l, a: alpha })
}

export function rgbToHsv({ r, g, b, a }: Rgba): Hsva {
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max ? d / max : 0, v: max, a }
}

export function hsvToRgb({ h, s, v, a }: Hsva): Rgba {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return { r: f(5), g: f(3), b: f(1), a }
}

export function rgbToHsl({ r, g, b, a }: Rgba): Hsla {
  const { h, v } = rgbToHsv({ r, g, b, a })
  const l = v - (v - Math.min(r, g, b)) / 2
  const s = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l)
  return { h, s, l, a }
}

export function hslToRgb({ h, s, l, a }: Hsla): Rgba {
  const v = l + s * Math.min(l, 1 - l)
  return hsvToRgb({ h, s: v ? 2 * (1 - l / v) : 0, v, a })
}

const round = (v: number, d = 0) => {
  const f = 10 ** d
  return Math.round(v * f) / f
}
const hex2 = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')

/**
 * Format a colour: `hex` → `#rrggbb` (`#rrggbbaa` when translucent), `rgb` → `rgb(r g b)` /
 * `rgb(r g b / a)`, `hsl` → `hsl(h s% l%)` / `hsl(h s% l% / a)` (CSS Color 4 syntax). Alpha is
 * dropped when `alpha` is false.
 */
export function formatColor(color: Rgba, format: ColorFormat = 'hex', alpha = true): string {
  const a = alpha ? clamp(color.a, 0, 1) : 1
  if (format === 'rgb') {
    const body = [color.r, color.g, color.b].map((c) => Math.round(clamp(c, 0, 1) * 255)).join(' ')
    return a < 1 ? `rgb(${body} / ${round(a, 2)})` : `rgb(${body})`
  }
  if (format === 'hsl') {
    const { h, s, l } = rgbToHsl(color)
    const body = `${round(h)} ${round(s * 100)}% ${round(l * 100)}%`
    return a < 1 ? `hsl(${body} / ${round(a, 2)})` : `hsl(${body})`
  }
  const base = `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}`
  return a < 1 ? base + hex2(a) : base
}

/** Whether two colours are the same at 8-bit precision (what any of the formats can carry). */
export function sameColor(a: Rgba | null, b: Rgba | null): boolean {
  if (!a || !b) return a === b
  const q = (v: number) => Math.round(clamp(v, 0, 1) * 255)
  return q(a.r) === q(b.r) && q(a.g) === q(b.g) && q(a.b) === q(b.b) && q(a.a) === q(b.a)
}

/**
 * The picker state for a new value, keeping what the value can't say: a grey keeps the hue it had,
 * black keeps hue and saturation too. Without this the hue slider jumps to red whenever the square
 * is dragged to its grey edge, and back.
 */
export function hsvFromColor(color: Rgba, previous?: Hsva | null): Hsva {
  const next = rgbToHsv(color)
  if (!previous) return next
  if (next.v === 0) return { ...next, h: previous.h, s: previous.s }
  if (next.s === 0) return { ...next, h: previous.h }
  return next
}
