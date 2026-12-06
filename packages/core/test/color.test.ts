import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  hexToRgb,
  oklabLToTone,
  oklchToHex,
  rgbToHex,
  rgbToOklch,
  tonalPalette,
  toneToOklabL,
} from '../src/tokens/color.ts'
import { accentRoles, createColorScheme, defaultSeeds } from '../src/tokens/theme.ts'

describe('colour conversions', () => {
  it('parses short and long hex', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 1, g: 1, b: 1 })
    expect(rgbToHex(hexToRgb('#4f46e5'))).toBe('#4f46e5')
    expect(() => hexToRgb('nope')).toThrow(/Invalid hex/)
  })

  it('round-trips sRGB → OKLCH → sRGB', () => {
    for (const hex of ['#4f46e5', '#16a34a', '#d97706', '#000000', '#ffffff', '#808080', '#ff00ff']) {
      expect(oklchToHex(rgbToOklch(hexToRgb(hex)))).toBe(hex)
    }
  })

  it('tone ↔ OKLab L are inverses and monotonic', () => {
    let prev = -1
    for (let t = 0; t <= 100; t += 5) {
      const l = toneToOklabL(t)
      expect(l).toBeGreaterThan(prev)
      prev = l
      expect(oklabLToTone(l)).toBeCloseTo(t, 6)
    }
  })

  it('tonal palettes get lighter as tone increases', () => {
    const p = tonalPalette('#4f46e5')
    expect(p[0]).toBe('#000000')
    expect(p[100]).toBe('#ffffff')
    const lum = (h: string) => rgbToOklch(hexToRgb(h)).l
    expect(lum(p[10])).toBeLessThan(lum(p[40]))
    expect(lum(p[40])).toBeLessThan(lum(p[90]))
  })

  it('computes WCAG contrast correctly', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})

describe('generated colour schemes are accessible (WCAG AA)', () => {
  const seedSets = [defaultSeeds, { ...defaultSeeds, primary: '#e11d48' }, { ...defaultSeeds, primary: '#facc15' }, { ...defaultSeeds, primary: '#14b8a6' }]
  for (const seeds of seedSets) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${seeds.primary} / ${mode}: on-colour pairs reach ≥ 4.5:1`, () => {
        const s = createColorScheme(seeds, mode)
        for (const role of accentRoles) {
          expect(contrastRatio(s[role]!, s[`on-${role}`]!)).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(s[`${role}-container`]!, s[`on-${role}-container`]!)).toBeGreaterThanOrEqual(4.5)
        }
        expect(contrastRatio(s.surface!, s['on-surface']!)).toBeGreaterThanOrEqual(7)
        expect(contrastRatio(s.surface!, s['on-surface-variant']!)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(s.surface!, s.outline!)).toBeGreaterThanOrEqual(3) // non-text UI (1.4.11)
      })
    }
  }
})
