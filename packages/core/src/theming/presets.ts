/**
 * Curated theme presets. Each preset is a complete `ThemeOptions` (seeds + shape + motion
 * + fonts), so it can be rendered with `themeToCss(preset.options)`, scoped with
 * `<WThemeProvider :preset>`, exported to Figma/DTCG or shared as a URL.
 *
 * Every preset is verified by a test to meet WCAG AA for all text/background role pairs in
 * both light and dark mode (see `auditContrast`).
 */
import type { ThemeOptions } from '../tokens/theme.ts'

export interface ThemePreset {
  id: string
  name: string
  description: string
  options: ThemeOptions
}

export const themePresets: readonly ThemePreset[] = [
  {
    id: 'wave',
    name: 'Wave',
    description: 'The WaveKit default: indigo with sky accents, expressive springs, M3 Expressive shapes.',
    options: { seeds: { primary: '#4f46e5', secondary: '#64748b', tertiary: '#0ea5e9' }, roundness: 1, motion: 'expressive' },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Calm teal and deep blue; slightly softer corners. Good for health and finance.',
    options: { seeds: { primary: '#0e7490', secondary: '#475569', tertiary: '#2563eb' }, roundness: 1.15, motion: 'expressive' },
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Natural greens with an amber accent and standard (calmer) motion.',
    options: { seeds: { primary: '#15803d', secondary: '#57534e', tertiary: '#b45309' }, roundness: 0.85, motion: 'standard' },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm coral and violet, extra-round shapes and playful springs. Consumer and social apps.',
    options: { seeds: { primary: '#e11d48', secondary: '#78716c', tertiary: '#7c3aed' }, roundness: 1.5, motion: 'expressive' },
  },
  {
    id: 'grape',
    name: 'Grape',
    description: 'Rich purple with a pink accent; the default shape scale.',
    options: { seeds: { primary: '#7e22ce', secondary: '#6b7280', tertiary: '#db2777' }, roundness: 1, motion: 'expressive' },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    description: 'Near-monochrome, sharp corners and standard motion. Dense, professional dashboards.',
    options: {
      seeds: { primary: '#334155', secondary: '#52525b', tertiary: '#0369a1', neutral: '#64748b' },
      roundness: 0.4,
      motion: 'standard',
    },
  },
  {
    id: 'mono',
    name: 'Mono',
    description: 'Editorial black and white with square corners and a monospace display font.',
    options: {
      seeds: { primary: '#18181b', secondary: '#3f3f46', tertiary: '#a16207', neutral: '#71717a' },
      roundness: 0,
      motion: 'standard',
      fonts: { display: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace" },
    },
  },
]

/** Look up a preset by id (case-insensitive). */
export function getPreset(id: string): ThemePreset | undefined {
  const key = id.trim().toLowerCase()
  return themePresets.find((p) => p.id === key)
}

/** Merge a preset with overrides (seeds are merged key by key). */
export function resolveThemeOptions(preset: string | ThemePreset | undefined, overrides: ThemeOptions = {}): ThemeOptions {
  const base = typeof preset === 'string' ? getPreset(preset)?.options : preset?.options
  return {
    ...base,
    ...overrides,
    seeds: { ...base?.seeds, ...overrides.seeds },
    fonts: base?.fonts || overrides.fonts ? { ...base?.fonts, ...overrides.fonts } : undefined,
  }
}
