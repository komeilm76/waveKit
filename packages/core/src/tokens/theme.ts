/**
 * Theme = colour scheme (generated from seeds) + scales + motion, serialised to CSS
 * custom properties. Components only ever read `var(--wk-*)`, which makes theming,
 * dark mode, scoped themes and future React/Angular ports trivial.
 */
import { tonalPalette, type TonalPalette } from './color.ts'
import {
  blur,
  glassDark,
  glassEdge,
  glassWash,
  elevation,
  fontFamily,
  perspective,
  radius,
  spacing,
  stateOpacity,
  touchTarget,
  typeScale,
  zIndex,
} from './scales.ts'
import { motionCssVars, type MotionScheme } from '../motion/tokens.ts'

export type ColorMode = 'light' | 'dark'

export interface ThemeSeeds {
  primary: string
  secondary?: string
  tertiary?: string
  error?: string
  success?: string
  warning?: string
  /** Hue source for neutral surfaces. Defaults to primary (subtly tinted neutrals). */
  neutral?: string
}

export const defaultSeeds: Required<ThemeSeeds> = {
  primary: '#4f46e5',
  secondary: '#64748b',
  tertiary: '#0ea5e9',
  error: '#dc2626',
  success: '#16a34a',
  warning: '#d97706',
  neutral: '#4f46e5',
}

export const accentRoles = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'] as const
export type AccentRole = (typeof accentRoles)[number]

export type ColorScheme = Record<string, string>

interface Palettes {
  accents: Record<AccentRole, TonalPalette>
  neutral: TonalPalette
  neutralVariant: TonalPalette
}

function buildPalettes(seeds: ThemeSeeds): Palettes {
  const s = { ...defaultSeeds, ...seeds, neutral: seeds.neutral ?? seeds.primary ?? defaultSeeds.neutral }
  const accents = {} as Record<AccentRole, TonalPalette>
  for (const role of accentRoles) accents[role] = tonalPalette(s[role])
  return {
    accents,
    neutral: tonalPalette(s.neutral, 0.008),
    neutralVariant: tonalPalette(s.neutral, 0.02),
  }
}

/** Generate every semantic colour role for a mode. */
export function createColorScheme(seeds: ThemeSeeds, mode: ColorMode): ColorScheme {
  const p = buildPalettes(seeds)
  const dark = mode === 'dark'
  const scheme: ColorScheme = {}

  for (const role of accentRoles) {
    const t = p.accents[role]
    scheme[role] = dark ? t[80] : t[40]
    scheme[`on-${role}`] = dark ? t[20] : t[100]
    scheme[`${role}-container`] = dark ? t[30] : t[90]
    scheme[`on-${role}-container`] = dark ? t[90] : t[10]
  }

  const n = p.neutral
  const nv = p.neutralVariant
  Object.assign(scheme, {
    background: dark ? n[6] : n[98],
    'on-background': dark ? n[90] : n[10],
    surface: dark ? n[6] : n[98],
    'on-surface': dark ? n[90] : n[10],
    'surface-variant': dark ? nv[30] : nv[90],
    'on-surface-variant': dark ? nv[80] : nv[30],
    'surface-container-lowest': dark ? n[4] : n[100],
    'surface-container-low': dark ? n[10] : n[96],
    'surface-container': dark ? n[12] : n[94],
    'surface-container-high': dark ? n[17] : n[92],
    'surface-container-highest': dark ? n[22] : n[90],
    'inverse-surface': dark ? n[90] : n[20],
    'inverse-on-surface': dark ? n[20] : n[95],
    'inverse-primary': dark ? p.accents.primary[40] : p.accents.primary[80],
    outline: dark ? nv[60] : nv[50],
    'outline-variant': dark ? nv[30] : nv[80],
    scrim: '#000000',
    shadow: '#000000',
  })
  return scheme
}

export interface ThemeOptions {
  seeds?: Partial<ThemeSeeds>
  motion?: MotionScheme
  /**
   * Corner roundness multiplier for the radius scale: 0 = sharp, 1 = default (M3 Expressive),
   * up to 2 = extra round. `none` and `full` are never scaled.
   */
  roundness?: number
  /** Font stack overrides. */
  fonts?: Partial<Record<keyof typeof fontFamily, string>>
}

/** Radius scale for a roundness multiplier (0–2), rounded to whole pixels. */
export function radiusScale(roundness = 1): Record<keyof typeof radius, string> {
  const k = Math.min(2, Math.max(0, Number.isFinite(roundness) ? roundness : 1))
  const out = {} as Record<keyof typeof radius, string>
  for (const [name, value] of Object.entries(radius) as Array<[keyof typeof radius, string]>) {
    out[name] = name === 'none' || name === 'full' ? value : `${Math.round(parseFloat(value) * k)}px`
  }
  return out
}

/** `--wk-font-*` variables for font overrides (scoped themes use this). */
export function fontCssVars(fonts: ThemeOptions['fonts'] = {}): Record<string, string> {
  return Object.fromEntries(Object.entries(fonts ?? {}).filter(([, v]) => !!v).map(([k, v]) => [`--wk-font-${k}`, v as string]))
}

/** `--wk-radius-*` variables for a roundness (scoped themes use this). */
export function shapeCssVars(roundness = 1): Record<string, string> {
  return Object.fromEntries(Object.entries(radiusScale(roundness)).map(([k, v]) => [`--wk-radius-${k}`, v]))
}

/** CSS variables that describe colour for one mode (`--wk-color-*`). */
export function colorCssVars(seeds: Partial<ThemeSeeds> = {}, mode: ColorMode = 'light'): Record<string, string> {
  const scheme = createColorScheme({ ...defaultSeeds, ...seeds }, mode)
  const vars: Record<string, string> = {}
  for (const [k, v] of Object.entries(scheme)) vars[`--wk-color-${k}`] = v
  return vars
}

/** CSS variables for everything that does not depend on colour mode. */
export function scaleCssVars(options: Pick<ThemeOptions, 'roundness' | 'fonts'> = {}): Record<string, string> {
  const vars: Record<string, string> = { ...shapeCssVars(options.roundness) }
  for (const [k, v] of Object.entries(spacing)) vars[`--wk-space-${k.replace('.', '_')}`] = v
  for (const [k, v] of Object.entries({ ...fontFamily, ...options.fonts })) vars[`--wk-font-${k}`] = v
  for (const [k, v] of Object.entries(typeScale)) {
    vars[`--wk-type-${k}-size`] = v.size
    vars[`--wk-type-${k}-line-height`] = v.lineHeight
    vars[`--wk-type-${k}-weight`] = String(v.weight)
    vars[`--wk-type-${k}-tracking`] = v.tracking
  }
  for (const [k, v] of Object.entries(elevation)) vars[`--wk-elevation-${k}`] = v
  for (const [k, v] of Object.entries(zIndex)) vars[`--wk-z-${k}`] = v
  for (const [k, v] of Object.entries(stateOpacity)) vars[`--wk-state-${k}`] = v
  for (const [k, v] of Object.entries(touchTarget)) vars[`--wk-target-${k}`] = v
  for (const [k, v] of Object.entries(perspective)) vars[`--wk-perspective-${k}`] = v
  for (const [k, v] of Object.entries(blur)) vars[`--wk-blur-${k}`] = v
  for (const [k, v] of Object.entries(glassWash)) vars[`--wk-glass-wash-${k}`] = v
  for (const [k, v] of Object.entries(glassDark)) vars[`--wk-glass-dark-${k}`] = v
  for (const [k, v] of Object.entries(glassEdge)) vars[`--wk-glass-edge-${k}`] = v
  for (const [k, v] of Object.entries(densityDeltas)) vars[`--wk-density-${k}`] = v
  return vars
}

/**
 * The density axis (Material density semantics: `default` is the roomiest). The deltas are
 * composed into every consumer's height/padding/gap at its consumption sites, floored so the
 * densest setting never draws an unusable control. `[data-density]` on ANY ancestor cascades
 * the values down; components set the attribute on their root only when they override.
 */
export const densityDeltas = {
  height: '0px',
  padding: '0px',
  gap: '0px',
  row: '0px',
} as const

/** Density states: comfortable is one step denser than default, compact the densest. */
export const densityStates: Array<[string, Record<string, string>]> = [
  ['comfortable', { height: '-8px', padding: '-4px', gap: '-2px', row: '-4px' }],
  ['compact', { height: '-16px', padding: '-8px', gap: '-4px', row: '-8px' }],
]

export interface ResolvedTheme {
  light: Record<string, string>
  dark: Record<string, string>
  scales: Record<string, string>
  motion: Record<string, string>
}

/** Resolve a complete theme into CSS variable maps. */
export function createTheme(options: ThemeOptions = {}): ResolvedTheme {
  return {
    light: colorCssVars(options.seeds, 'light'),
    dark: colorCssVars(options.seeds, 'dark'),
    scales: scaleCssVars(options),
    motion: motionCssVars(options.motion ?? 'expressive'),
  }
}

/** Serialise a variable map to a CSS declaration block body. */
export function cssVarsToString(vars: Record<string, string>, indent = '  '): string {
  return Object.entries(vars)
    .map(([k, v]) => `${indent}${k}: ${v};`)
    .join('\n')
}

/**
 * Render a full stylesheet for a theme. Supports `data-wk-theme="light|dark"` (forced) and
 * follows the OS preference otherwise. `data-wk-motion="standard"` swaps the spring scheme.
 */
export function themeToCss(options: ThemeOptions = {}, selector = ':root'): string {
  const theme = createTheme(options)
  const standard = motionCssVars('standard')
  const standardOnly = Object.fromEntries(Object.entries(standard).filter(([k]) => k.startsWith('--wk-spring-')))
  return [
    `${selector},\n[data-wk-theme="light"] {\n  color-scheme: light;\n${cssVarsToString(theme.light)}\n}`,
    `${selector} {\n${cssVarsToString(theme.scales)}\n${cssVarsToString(theme.motion)}\n}`,
    ...densityStates.map(
      ([state, deltas]) => `[data-density="${state}"] {\n${cssVarsToString(Object.fromEntries(Object.entries(deltas).map(([k, v]) => [`--wk-density-${k}`, v])))}\n}`,
    ),
    `[data-wk-theme="dark"] {\n  color-scheme: dark;\n${cssVarsToString(theme.dark)}\n}`,
    `@media (prefers-color-scheme: dark) {\n  ${selector}:not([data-wk-theme="light"]) {\n    color-scheme: dark;\n${cssVarsToString(theme.dark, '    ')}\n  }\n}`,
    `[data-wk-motion="standard"] {\n${cssVarsToString(standardOnly)}\n}`,
    `[data-wk-motion="expressive"] {\n${cssVarsToString(Object.fromEntries(Object.entries(theme.motion).filter(([k]) => k.startsWith('--wk-spring-'))))}\n}`,
  ].join('\n\n')
}
