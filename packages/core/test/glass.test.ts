import { describe, expect, it } from 'vitest'
import {
  createDisplacementMap,
  createSpecularMap,
  refractionProfile,
  roundedRectBorder,
  surfaceFunctions,
} from '../src/glass/displacement.ts'

describe('surface functions', () => {
  it('convex surfaces rise from 0 at the edge to 1 at the end of the bezel', () => {
    for (const name of ['convex-circle', 'convex-squircle'] as const) {
      const f = surfaceFunctions[name]
      expect(f(0)).toBeCloseTo(0, 6)
      expect(f(1)).toBeCloseTo(1, 6)
      expect(f(0.5)).toBeGreaterThan(0.5)
    }
  })
  it('concave is the complement of convex squircle', () => {
    expect(surfaceFunctions.concave(0.3)).toBeCloseTo(1 - surfaceFunctions['convex-squircle'](0.3), 10)
  })
})

describe('refraction profile (Snell’s law)', () => {
  it('convex glass pushes rays toward the centre (positive displacement)', () => {
    const p = refractionProfile({ surface: 'convex-squircle', bezel: 20, thickness: 20 })
    expect(p.magnitudes).toHaveLength(127)
    expect(p.maxDisplacement).toBeGreaterThan(0)
    expect(p.magnitudes.slice(5, 100).every((m) => m >= 0)).toBe(true)
  })
  it('concave glass pushes rays outward (negative displacement)', () => {
    const p = refractionProfile({ surface: 'concave', bezel: 20, thickness: 20 })
    expect(p.magnitudes.slice(5, 100).some((m) => m < 0)).toBe(true)
  })
  it('no refraction when glass has the same index as air', () => {
    const p = refractionProfile({ bezel: 20, thickness: 20, ior: 1 })
    expect(p.maxDisplacement).toBeCloseTo(0, 10)
  })
  it('flat top (end of bezel) does not displace', () => {
    const p = refractionProfile({ bezel: 20, thickness: 20 })
    expect(Math.abs(p.magnitudes.at(-1)!)).toBeLessThan(p.maxDisplacement * 0.05)
  })
})

describe('rounded-rect border query', () => {
  it('reports inset distance and outward normals', () => {
    const left = roundedRectBorder(1, 50, 200, 100, 20)
    expect(left.inset).toBeCloseTo(1, 6)
    expect(left.nx).toBe(-1)
    const center = roundedRectBorder(100, 50, 200, 100, 20)
    expect(center.inset).toBeCloseTo(50, 6)
    const outside = roundedRectBorder(-5, 50, 200, 100, 20)
    expect(outside.inset).toBeLessThan(0)
  })
})

describe('displacement map', () => {
  const profile = refractionProfile({ bezel: 16, thickness: 24 })
  const map = createDisplacementMap({ width: 120, height: 60, radius: 30, bezel: 16, profile })
  const px = (x: number, y: number) => {
    const i = (y * map.width + x) * 4
    return [map.data[i]!, map.data[i + 1]!, map.data[i + 2]!, map.data[i + 3]!]
  }

  it('has the right size and a physically-correct filter scale', () => {
    expect(map.data.length).toBe(120 * 60 * 4)
    expect(map.scale).toBeCloseTo(profile.maxDisplacement * 2, 10)
  })
  it('is neutral (128,128) in the flat centre', () => {
    expect(px(60, 30).slice(0, 2)).toEqual([128, 128])
  })
  it('points inward on the left/right/top/bottom edges', () => {
    expect(px(3, 30)[0]).toBeGreaterThan(128) // left edge → +x
    expect(px(116, 30)[0]).toBeLessThan(128) // right edge → −x
    expect(px(60, 3)[1]).toBeGreaterThan(128) // top edge → +y
    expect(px(60, 56)[1]).toBeLessThan(128) // bottom edge → −y
  })
  it('is mirror-symmetric', () => {
    expect(px(3, 30)[0]! - 128).toBeCloseTo(128 - px(116, 30)[0]!, -0.5)
  })
})

describe('specular map', () => {
  it('lights the rim and leaves the centre transparent', () => {
    const data = createSpecularMap({ width: 100, height: 100, radius: 50, bezel: 20, angle: -90 })
    const alpha = (x: number, y: number) => data[(y * 100 + x) * 4 + 3]!
    expect(alpha(50, 50)).toBe(0)
    expect(alpha(50, 1)).toBeGreaterThan(100) // top faces light from the top
    expect(alpha(1, 50)).toBeLessThan(alpha(50, 1)) // sides are perpendicular → dimmer
  })
})
