import { describe, expect, it } from 'vitest'
import { svgToDataUrl, wavyCirclePath, wavyLineTile } from '../src/shapes/wave.ts'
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
  it('amplitude 0 is a plain circle', () => {
    const radii = points(wavyCirclePath(0, 0, 10, 0, 6)).map(([x, y]) => Math.hypot(x, y))
    radii.forEach((r) => expect(r).toBeCloseTo(10, 1))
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
