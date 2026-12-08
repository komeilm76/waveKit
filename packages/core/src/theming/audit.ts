/**
 * Contrast audit for a generated colour scheme: every foreground/background role pair that
 * WaveKit components actually render, checked against WCAG 2.2 (1.4.3 text 4.5:1, 1.4.11
 * non-text UI 3:1).
 */
import { contrastRatio } from '../tokens/color.ts'
import { accentRoles, createColorScheme, defaultSeeds, type ColorMode, type ThemeSeeds } from '../tokens/theme.ts'

export interface ContrastCheck {
  foreground: string
  background: string
  ratio: number
  /** Minimum required ratio (4.5 for text, 3 for non-text UI such as outlines). */
  required: number
  pass: boolean
  kind: 'text' | 'ui'
}

const TEXT_PAIRS: Array<[string, string]> = [
  ['on-background', 'background'],
  ['on-surface', 'surface'],
  ['on-surface-variant', 'surface-variant'],
  ['on-surface', 'surface-container-low'],
  ['on-surface', 'surface-container'],
  ['on-surface', 'surface-container-high'],
  ['on-surface', 'surface-container-highest'],
  ['on-surface-variant', 'surface-container-highest'],
  ['inverse-on-surface', 'inverse-surface'],
]

export function auditContrast(seeds: Partial<ThemeSeeds> = {}, mode: ColorMode = 'light'): ContrastCheck[] {
  const scheme = createColorScheme({ ...defaultSeeds, ...seeds }, mode)
  const pairs: Array<[string, string, ContrastCheck['kind']]> = []
  for (const role of accentRoles) {
    pairs.push([`on-${role}`, role, 'text'], [`on-${role}-container`, `${role}-container`, 'text'])
  }
  for (const [fg, bg] of TEXT_PAIRS) pairs.push([fg, bg, 'text'])
  // Primary as text/icon colour on surfaces (links, text buttons, selected icons).
  pairs.push(['primary', 'surface', 'text'], ['primary', 'surface-container', 'text'])
  // Non-text: outlines must be distinguishable from the surface they sit on.
  pairs.push(['outline', 'surface', 'ui'], ['outline', 'surface-container-highest', 'ui'])
  return pairs.map(([fg, bg, kind]) => {
    const ratio = Math.round(contrastRatio(scheme[fg]!, scheme[bg]!) * 100) / 100
    const required = kind === 'text' ? 4.5 : 3
    return { foreground: fg, background: bg, ratio, required, pass: ratio >= required, kind }
  })
}

/** Convenience: true when every check passes in both modes. */
export function passesContrast(seeds: Partial<ThemeSeeds> = {}): boolean {
  return (['light', 'dark'] as const).every((m) => auditContrast(seeds, m).every((c) => c.pass))
}
