/**
 * Export a theme as a W3C Design Tokens (DTCG 2025.10) document, one per colour mode, for
 * Style Dictionary, Tokens Studio, Figma importers and other token tools.
 *
 * Type mapping (spec §8–9): colours → `color` (sRGB components + hex), radii/spacing →
 * `dimension` (px), type sizes → `dimension` (rem), families → `fontFamily`, weights →
 * `fontWeight`, durations → `duration` (ms), easings → `cubicBezier`, elevation → `shadow`,
 * type roles → `typography`. Springs have no DTCG type: they are exported as their settle
 * `duration` with the physical parameters in `$extensions["dev.wavekit"]`.
 */
import { hexToRgb } from '../tokens/color.ts'
import { createColorScheme, defaultSeeds, radiusScale, type ColorMode, type ThemeOptions } from '../tokens/theme.ts'
import { elevation, fontFamily, spacing, typeScale } from '../tokens/scales.ts'
import { durations, easings, getSpring, springSchemes, springTokenNames } from '../motion/tokens.ts'
import { springToCss } from '../motion/spring.ts'

type Json = Record<string, unknown>

export interface DtcgColor {
  colorSpace: 'srgb'
  components: [number, number, number]
  alpha?: number
  hex: string
}

const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d

export function dtcgColor(hex: string, alpha = 1): DtcgColor {
  const { r, g, b } = hexToRgb(hex)
  const c: DtcgColor = { colorSpace: 'srgb', components: [round(r), round(g), round(b)], hex: hex.toLowerCase() }
  if (alpha !== 1) c.alpha = alpha
  return c
}

/** Parse a CSS length in px or rem into a DTCG dimension. */
export function dtcgDimension(css: string): { value: number; unit: 'px' | 'rem' } {
  const m = /^(-?[\d.]+)(px|rem)?$/.exec(css.trim())
  if (!m) throw new Error(`Not a px/rem length: ${css}`)
  return { value: Number(m[1]), unit: (m[2] as 'px' | 'rem' | undefined) ?? 'px' }
}

/** Split a CSS font stack into family names (quotes removed). */
export function fontStack(css: string): string[] {
  return css.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
}

/** Parse WaveKit's elevation shadow syntax (`0 1px 2px 0 rgb(0 0 0 / 0.14), …`). */
export function parseShadows(css: string): Json[] {
  if (css === 'none') return []
  return css.split(/,(?![^(]*\))/).map((layer) => {
    const color = /rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/.exec(layer)
    const lengths = layer.replace(/rgb\([^)]*\)/, '').trim().split(/\s+/).map((v) => dtcgDimension(v === '0' ? '0px' : v))
    const [offsetX, offsetY, blur, spread] = lengths
    const [r, g, b, a] = color ? color.slice(1).map(Number) : [0, 0, 0, 1]
    const hex = `#${[r, g, b].map((v) => v!.toString(16).padStart(2, '0')).join('')}`
    return { color: dtcgColor(hex, a), offsetX, offsetY, blur, spread }
  })
}

function bezier(css: string): [number, number, number, number] {
  if (css === 'linear') return [0, 0, 1, 1]
  const nums = /cubic-bezier\(([^)]+)\)/.exec(css)![1]!.split(',').map(Number)
  return nums as [number, number, number, number]
}

export function toDesignTokens(options: ThemeOptions = {}, mode: ColorMode = 'light'): Json {
  const scheme = createColorScheme({ ...defaultSeeds, ...options.seeds }, mode)
  const motion = options.motion ?? 'expressive'
  const fonts = { ...fontFamily, ...options.fonts }

  const color: Json = { $type: 'color', $description: `WaveKit colour roles (${mode} mode), generated in OKLCH from seed colours.` }
  for (const [role, hex] of Object.entries(scheme)) color[role] = { $value: dtcgColor(hex) }

  const radius: Json = { $type: 'dimension' }
  for (const [k, v] of Object.entries(radiusScale(options.roundness))) radius[k] = { $value: dtcgDimension(v) }

  const space: Json = { $type: 'dimension', $description: '4 px grid; keys are multiples of 4 px (0_5 = 2 px).' }
  for (const [k, v] of Object.entries(spacing)) space[k.replace('.', '_')] = { $value: dtcgDimension(v) }

  const family: Json = { $type: 'fontFamily' }
  for (const [k, v] of Object.entries(fonts)) family[k] = { $value: fontStack(v) }

  const typography: Json = { $type: 'typography' }
  for (const [role, t] of Object.entries(typeScale)) {
    const size = dtcgDimension(t.size)
    const lh = dtcgDimension(t.lineHeight)
    typography[role] = {
      $value: {
        fontFamily: role.startsWith('display') || role.startsWith('headline') ? '{font.family.display}' : '{font.family.sans}',
        fontSize: size,
        fontWeight: t.weight,
        // DTCG letterSpacing is a dimension (px/rem): convert em → rem relative to the size
        letterSpacing: { value: round(parseFloat(t.tracking) * size.value), unit: 'rem' },
        lineHeight: round(lh.value / size.value, 3),
      },
    }
  }

  const shadow: Json = { $type: 'shadow' }
  for (const [k, v] of Object.entries(elevation)) if (v !== 'none') shadow[k] = { $value: parseShadows(v) }

  const duration: Json = { $type: 'duration' }
  for (const [k, v] of Object.entries(durations)) duration[k] = { $value: { value: v, unit: 'ms' } }

  const easing: Json = { $type: 'cubicBezier' }
  for (const [k, v] of Object.entries(easings)) easing[k] = { $value: bezier(v) }

  const spring: Json = {
    $type: 'duration',
    $description: `Spring settle durations (${motion} scheme). Use the CSS linear() easing from --wk-spring-* or the physics in $extensions.`,
  }
  for (const name of springTokenNames) {
    const t = springSchemes[motion][name]
    const css = springToCss(getSpring(name, motion))
    spring[name] = {
      $value: { value: css.duration, unit: 'ms' },
      $extensions: { 'dev.wavekit': { dampingRatio: t.ratio, stiffness: t.stiffness, cssVar: `--wk-spring-${name}` } },
    }
  }

  return {
    $description: `WaveKit design tokens (${mode} mode). Generated by @wavekit/core toDesignTokens(); DTCG Format Module 2025.10.`,
    color,
    radius,
    space,
    font: { family, weight: { $type: 'fontWeight', regular: { $value: 400 }, medium: { $value: 500 }, semibold: { $value: 600 }, bold: { $value: 700 } } },
    typography,
    shadow,
    motion: { duration, easing, spring },
  }
}
