import { describe, expect, it } from 'vitest'
import { LOADING_SHAPES, determinateLoadingFrame, loadingFrame, morphRadii, morphSpring, radiiToPath, radiiToPolygon, shapeRadii, type MaterialShape } from '../src/shapes/morph.ts'

const ALL: MaterialShape[] = ['circle', 'softBurst', 'cookie9', 'pentagon', 'pill', 'sunny', 'cookie4', 'oval', 'square', 'clover', 'flower']

describe('material shape library (polar radii)', () => {
  it('every shape is normalised to a max radius of 1, positive and finite everywhere', () => {
    for (const s of ALL) {
      const r = shapeRadii(s, 96)
      expect(r).toHaveLength(96)
      expect(Math.max(...r)).toBeCloseTo(1, 6)
      expect(Math.min(...r)).toBeGreaterThan(0.3)
      expect([...r].every(Number.isFinite)).toBe(true)
    }
  })

  it('shapes have the expected number of lobes (local maxima)', () => {
    const lobes = (s: MaterialShape) => {
      const r = shapeRadii(s, 360)
      let n = 0
      for (let i = 0; i < r.length; i++) if (r[i]! > r[(i + 359) % 360]! && r[i]! >= r[(i + 1) % 360]!) n++
      return n
    }
    expect(lobes('softBurst')).toBe(10)
    expect(lobes('cookie9')).toBe(9)
    expect(lobes('pentagon')).toBe(5)
    expect(lobes('sunny')).toBe(8)
    expect(lobes('cookie4')).toBe(4)
    expect(lobes('oval')).toBe(2)
    expect(lobes('pill')).toBe(2)
  })

  it('morphs interpolate point-for-point and clamp negative radii', () => {
    const a = shapeRadii('circle', 8)
    const b = shapeRadii('cookie4', 8)
    expect([...morphRadii(a, b, 0)]).toEqual([...a])
    expect([...morphRadii(a, b, 1)]).toEqual([...b])
    expect(Math.min(...morphRadii(a, b, 40))).toBe(0)
  })

  it('paths and polygons are closed and well-formed', () => {
    const d = radiiToPath(shapeRadii('circle', 4), 10, 10, 10)
    expect(d).toBe('M20 10L10 20L0 10L10 0Z')
    expect(radiiToPolygon(shapeRadii('circle', 4))).toBe('polygon(100% 50%, 50% 100%, 0% 50%, 50% 0%)')
  })

  it('the morph spring starts at 0, overshoots a little and settles at 1', () => {
    expect(morphSpring(0)).toBe(0)
    const samples = Array.from({ length: 100 }, (_, i) => morphSpring(i * 10))
    expect(Math.max(...samples)).toBeGreaterThan(1)
    expect(Math.max(...samples)).toBeLessThan(1.15)
    expect(morphSpring(1200)).toBeCloseTo(1, 2)
  })

  it('indeterminate frames cycle through the seven M3 shapes and keep rotating', () => {
    expect(LOADING_SHAPES).toHaveLength(7)
    const settled = loadingFrame(649.99)
    expect(settled.radii[0]).toBeCloseTo(shapeRadii('cookie9')[0]!, 1)
    const a = loadingFrame(100).rotation
    const b = loadingFrame(200).rotation
    expect(b).toBeGreaterThan(a)
  })

  it('determinate frames go from a circle to a soft burst', () => {
    expect([...determinateLoadingFrame(0).radii].every((r) => r === 1)).toBe(true)
    expect([...determinateLoadingFrame(1).radii]).toEqual([...shapeRadii('softBurst')])
    expect(determinateLoadingFrame(2).rotation).toBe(180)
  })
})
