/**
 * Framework-neutral WaveKit configuration: the shape every adapter (Vue, React, Angular) provides
 * through its own context mechanism, plus the pure resolution rules (precedence, colour mode,
 * reduced motion, theme scope). Adapters only store and react to the values.
 */
import type { MotionScheme } from '../motion/index.ts'
import type { ColorMode, ThemeOptions, ThemeSeeds } from '../tokens/index.ts'
import { colorCssVars, fontCssVars, shapeCssVars } from '../tokens/index.ts'
import type { GlassClarity } from '../glass/material.ts'
import { getPreset } from '../theming/index.ts'

export type ThemeMode = 'light' | 'dark' | 'auto'
export type ReducedMotionPolicy = 'user' | 'always' | 'never'
/**
 * Liquid Glass preference: `true` (or `'light'`) = adaptive glass that keeps the theme's text colour,
 * `'dark'` = dark glass with white text (for photos and video), `false` = no glass.
 */
export type GlassPreference = boolean | 'light' | 'dark'
/** The site's glass transparency level (iOS 27's system slider, re-exported from the materials). */
export type { GlassClarity } from '../glass/material.ts'
/** A resolved glass tint, or `null` when the surface is not glass. */
export type GlassTint = 'light' | 'dark'

export interface WaveKitConfig {
  /** Colour mode. `auto` follows the OS. */
  theme: ThemeMode
  /** Spring personality: `expressive` (bouncy, delightful) or `standard` (calm, utilitarian). */
  motion: MotionScheme
  /**
   * `user` follows `prefers-reduced-motion` (default, recommended), `always` forces reduced
   * motion, `never` ignores the OS setting (only for demos — never ship this to users).
   */
  reducedMotion: ReducedMotionPolicy
  /** Global ripple switch. */
  ripple: boolean
  /**
   * Site-wide Liquid Glass: every component with a glass surface (buttons with a container, cards,
   * fields, switches, sliders, toolbars, tabs, menus, dialogs) renders it unless its own `glass`
   * prop says otherwise. Nestable through providers (`false` turns it off for a dense region).
   */
  glass?: GlassPreference
  /**
   * The site's glass transparency level (iOS 27's system slider): `clear` is the ultra-clear end,
   * `regular` the default, `dense` the most tinted. The provider writes `[data-glass-clarity]` on
   * its root; ambient glass surfaces (a `WGlass` without its own material) take it as their default
   * clarity. A material, a layer level or a state wash always wins, and
   * `prefers-reduced-transparency` still forces every glass opaque.
   */
  glassClarity?: GlassClarity
  /**
   * Custom seed colours of the nearest provider. Carried in context so surfaces rendered
   * outside the provider's DOM subtree (dialogs, menus, tooltips) keep the same brand colours.
   */
  seeds?: Partial<ThemeSeeds>
  /** Corner roundness (0–2) of the nearest provider that set one; carried for portalled surfaces. */
  roundness?: number
  /** Font overrides of the nearest provider that set them. */
  fonts?: ThemeOptions['fonts']
}

export const defaultConfig: Readonly<WaveKitConfig> = Object.freeze({
  theme: 'auto',
  motion: 'expressive',
  reducedMotion: 'user',
  ripple: true,
})

/** Resolve `auto` to a concrete mode given the OS preference. */
export function resolveColorMode(theme: ThemeMode, prefersDark: boolean): ColorMode {
  return theme === 'auto' ? (prefersDark ? 'dark' : 'light') : theme
}

/** Combine the app policy with the OS `prefers-reduced-motion` preference. */
export function resolveReducedMotion(policy: ReducedMotionPolicy, osReduced: boolean): boolean {
  return policy === 'always' ? true : policy === 'never' ? false : osReduced
}

/**
 * A component's glass tint: its own `glass` prop wins (`false` turns glass off inside a glass site),
 * `undefined` inherits the provider's preference.
 */
export function resolveGlass(local: GlassPreference | undefined, inherited: GlassPreference | undefined): GlassTint | null {
  const pref = local ?? inherited
  return pref === 'dark' ? 'dark' : pref ? 'light' : null
}

/** Props a theme provider accepts; every field is optional and falls back to the parent. */
export interface ThemeProviderInput {
  theme?: ThemeMode
  motion?: MotionScheme
  reducedMotion?: ReducedMotionPolicy
  ripple?: boolean
  glass?: GlassPreference
  glassClarity?: GlassClarity
  seeds?: Partial<ThemeSeeds>
  preset?: string
  roundness?: number
  fonts?: ThemeOptions['fonts']
}

/** What a provider sets *itself* (props or preset). Inherited values cascade through the DOM. */
export interface OwnTheme {
  seeds?: Partial<ThemeSeeds>
  roundness?: number
  fonts?: ThemeOptions['fonts']
}

/**
 * Provider precedence: explicit props > preset > parent provider. Returns the config to provide
 * to descendants and the parts the provider must write onto its own element.
 */
export function resolveProviderConfig(parent: WaveKitConfig, input: ThemeProviderInput): { config: WaveKitConfig; own: OwnTheme } {
  const preset = input.preset ? getPreset(input.preset)?.options : undefined
  const own: OwnTheme = {
    seeds: input.seeds || preset?.seeds ? { ...preset?.seeds, ...input.seeds } : undefined,
    roundness: input.roundness ?? preset?.roundness,
    fonts: input.fonts ?? preset?.fonts,
  }
  return {
    own,
    config: {
      theme: input.theme ?? parent.theme,
      motion: input.motion ?? preset?.motion ?? parent.motion,
      reducedMotion: input.reducedMotion ?? parent.reducedMotion,
      ripple: input.ripple ?? parent.ripple,
      glass: input.glass ?? parent.glass,
      glassClarity: input.glassClarity ?? parent.glassClarity,
      seeds: own.seeds ?? parent.seeds,
      roundness: own.roundness ?? parent.roundness,
      fonts: own.fonts ?? parent.fonts,
    },
  }
}

/** Inline custom properties for seeds / roundness / fonts, or `undefined` when nothing is set. */
export function themeStyle(theme: OwnTheme, mode: ColorMode): Record<string, string> | undefined {
  if (!theme.seeds && theme.roundness === undefined && !theme.fonts) return undefined
  return {
    ...(theme.seeds ? colorCssVars(theme.seeds, mode) : {}),
    ...(theme.roundness !== undefined ? shapeCssVars(theme.roundness) : {}),
    ...fontCssVars(theme.fonts),
  }
}

export interface ThemeScopeAttrs {
  'data-wk-theme'?: string
  'data-wk-motion': string
  'data-wk-reduced-motion'?: string
}

export interface ThemeScope {
  attrs: ThemeScopeAttrs
  style: Record<string, string> | undefined
}

/**
 * Attributes and style that re-create the current theme on an element *outside* the provider's
 * DOM subtree (portalled dialogs, popovers, menus, tooltips, snackbars).
 */
export function themeScope(config: WaveKitConfig, mode: ColorMode, reduced: boolean): ThemeScope {
  return {
    attrs: {
      // `auto` without seeds can stay implicit (the media query in tokens.css handles it).
      'data-wk-theme': config.theme === 'auto' && !config.seeds ? undefined : mode,
      'data-wk-motion': config.motion,
      'data-wk-reduced-motion': reduced ? 'true' : undefined,
    },
    style: themeStyle(config, mode),
  }
}

/**
 * The provider element's `data-wk-theme`. During SSR and hydration `auto` (without seeds) renders
 * no attribute, so the `prefers-color-scheme` media query decides (no light flash for dark-mode
 * users, and hydration matches the server markup); the resolved mode is applied once mounted.
 */
export function providerThemeAttr(theme: ThemeMode, mode: ColorMode, hasOwnSeeds: boolean, mounted: boolean): ColorMode | undefined {
  return theme === 'auto' && !hasOwnSeeds && !mounted ? undefined : mode
}
