import { describe, expect, it } from 'vitest'
import { svgToDataUrl, wavyCirclePath, wavyLineTile, wavyRingWaves } from '../src/shapes/wave.ts'
import { getInitials, hashString } from '../src/utils/text.ts'

function points(d: string) {
  return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const)
}

describe('wavyCirclePath', () => {
  it('starts at 12 o’clock, closes, and oscillates within r ± amplitude', () => {
    const d = wavyCirclePath(24, 24, 18, 2, 8)
    const pts = points(d)
    expect(d.endsWith('Z')).toBe(true)
    expect(pts[0]).toEqual([24, 6])
    const radii = pts.map(([x, y]) => Math.hypot(x - 24, y - 24))
    expect(Math.max(...radii)).toBeLessThanOrEqual(20.01)
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(15.99)
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(3.9)
  })
  it('samples 24 points per wave (12 showed corners on a thick stroke)', () => {
    expect(points(wavyCirclePath(48, 48, 40, 3, 9))).toHaveLength(9 * 24 + 1)
  })
  it('amplitude 0 is a plain circle', () => {
    const radii = points(wavyCirclePath(0, 0, 10, 0, 6)).map(([x, y]) => Math.hypot(x, y))
    radii.forEach((r) => expect(r).toBeCloseTo(10, 1))
  })
})

describe('wavyRingWaves', () => {
  it('one wave per 14 px at the default 4 px stroke, longer waves for a thicker one', () => {
    const r = 40.4 // the 96 px ring
    expect(wavyRingWaves(r, 4)).toBe(Math.round((2 * Math.PI * r) / 14))
    expect(wavyRingWaves(r, 8)).toBe(Math.round((2 * Math.PI * r) / 28))
    // The stroke never folds over itself: a wavelength stays at least 3.5 strokes long.
    for (const t of [2, 4, 6, 8, 12]) expect((2 * Math.PI * r) / wavyRingWaves(r, t)).toBeGreaterThanOrEqual(t * 3.5 - 1)
    expect(wavyRingWaves(5, 4)).toBe(6)
  })
})

describe('wavyLineTile', () => {
  it('builds a tileable svg sized to amplitude + thickness', () => {
    const { svg, height } = wavyLineTile(40, 3, 4)
    expect(height).toBe(10)
    expect(svg).toContain('width="40"')
    expect(svg).toContain('stroke-width="4"')
    expect(svgToDataUrl(svg).startsWith('url("data:image/svg+xml,%3Csvg')).toBe(true)
  })
})

describe('text utils', () => {
  it('initials', () => {
    expect(getInitials('Ada Lovelace')).toBe('AL')
    expect(getInitials('john ronald reuel tolkien')).toBe('JT')
    expect(getInitials('plato')).toBe('P')
    expect(getInitials('  ')).toBe('')
    expect(getInitials('élodie durand')).toBe('ÉD')
    expect(getInitials('jane.doe')).toBe('JD')
  })
  it('hash is stable and spreads', () => {
    expect(hashString('Ada')).toBe(hashString('Ada'))
    expect(hashString('Ada')).not.toBe(hashString('Adb'))
    expect(hashString('')).toBe(0x811c9dc5)
  })
})
