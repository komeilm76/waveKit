/**
 * Colour science for WaveKit.
 *
 * Palettes are generated in **OKLCH** — a perceptually uniform space — so that
 * "tone 40" of blue and "tone 40" of yellow look equally light. This is the same idea
 * behind Material 3's HCT dynamic colour, implemented with a much smaller footprint.
 */
import { clamp } from '../utils/math.ts'

export interface Rgb {
  r: number
  g: number
  b: number
}
export interface Oklch {
  /** Lightness 0 – 1 */
  l: number
  /** Chroma 0 – ~0.37 */
  c: number
  /** Hue in degrees 0 – 360 */
  h: number
}

export function hexToRgb(hex: string): Rgb {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) throw new Error(`[wavekit] Invalid hex colour: "${hex}"`)
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const to = (v: number) =>
    Math.round(clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

export function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const lr = toLinear(r)
  const lg = toLinear(g)
  const lb = toLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.sqrt(A * A + B * B)
  let h = (Math.atan2(B, A) * 180) / Math.PI
  if (h < 0) h += 360
  return { l: L, c, h: c < 1e-6 ? 0 : h }
}

/** OKLCH → sRGB, *unclamped* (values may fall outside 0–1 when out of gamut). */
export function oklchToRgbUnclamped({ l: L, c, h }: Oklch): Rgb {
  const hr = (h * Math.PI) / 180
  const A = c * Math.cos(hr)
  const B = c * Math.sin(hr)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return {
    r: toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  }
}

function inGamut({ r, g, b }: Rgb, eps = 1e-4): boolean {
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps
}

/** OKLCH → sRGB with gamut mapping by chroma reduction (preserves lightness & hue). */
export function oklchToRgb(color: Oklch): Rgb {
  const direct = oklchToRgbUnclamped(color)
  if (inGamut(direct)) return direct
  let lo = 0
  let hi = color.c
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inGamut(oklchToRgbUnclamped({ ...color, c: mid }))) lo = mid
    else hi = mid
  }
  return oklchToRgbUnclamped({ ...color, c: lo })
}

export function oklchToHex(color: Oklch): string {
  return rgbToHex(oklchToRgb(color))
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/** WCAG 2.x contrast ratio (1 – 21). AA body text needs ≥ 4.5, large text/UI ≥ 3. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/** Standard tone stops (same set as Material 3 tonal palettes). */
export const TONES = [0, 4, 6, 10, 12, 17, 20, 22, 25, 30, 35, 40, 50, 60, 70, 80, 87, 90, 92, 94, 95, 96, 98, 99, 100] as const
export type Tone = (typeof TONES)[number]
export type TonalPalette = Record<Tone, string>

/**
 * Convert a Material-style tone (CIELAB L*, 0–100) to OKLab lightness.
 * L* → relative luminance Y (CIE 1976) → OKLab L = ∛Y (exact for neutrals).
 * This keeps WaveKit tones numerically compatible with Material 3 tones.
 */
export function toneToOklabL(tone: number): number {
  const t = clamp(tone, 0, 100)
  const y = t > 8 ? ((t + 16) / 116) ** 3 : t / 903.2962962
  return Math.cbrt(y)
}

/** Inverse of {@link toneToOklabL}. */
export function oklabLToTone(l: number): number {
  const y = clamp(l, 0, 1) ** 3
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : y * 903.2962962
}

/**
 * Build a tonal palette from a seed colour. Tone = CIELAB L* (Material-compatible).
 * @param chroma override chroma (e.g. tiny chroma for tinted neutrals)
 */
export function tonalPalette(seed: string, chroma?: number): TonalPalette {
  const base = rgbToOklch(hexToRgb(seed))
  const c = chroma ?? base.c
  const out = {} as TonalPalette
  for (const tone of TONES) {
    if (tone === 0) out[tone] = '#000000'
    else if (tone === 100) out[tone] = '#ffffff'
    else out[tone] = oklchToHex({ l: toneToOklabL(tone), c, h: base.h })
  }
  return out
}

/** Mix two hex colours in OKLab-ish space (simple, perceptually pleasant). */
export function mixHex(a: string, b: string, amount: number): string {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  const t = clamp(amount, 0, 1)
  return rgbToHex({ r: ca.r + (cb.r - ca.r) * t, g: ca.g + (cb.g - ca.g) * t, b: ca.b + (cb.b - ca.b) * t })
}
