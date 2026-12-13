/**
 * Per-corner radii for the glass maps: a shape whose corners differ (a split button's half: a round
 * end and a tight end) gets its distance, normals, rim light and mask along its real outline. One
 * number still means every corner, and gives the same maps as before.
 */
import { describe, expect, it } from 'vitest'
import {
  clampShapeRadius,
  cornerRadii,
  createRimLightMap,
  radiusFromCorners,
  radiusKey,
  roundedRectBorder,
  roundedRectPath,
  shapeMaskUrl,
} from '../src/glass/displacement.ts'

describe('per-corner radii', () => {
  // 120 × 40: the start (left) end a capsule (20), the end (right) corners 8 px — the main half of a split button
  const half = [20, 8, 8, 20] as const

  it('each quadrant is measured against its own corner', () => {
    // (117, 3) is 7.1 px from the 8 px corner's centre (112, 8): inside it, but 24 px from a 20 px
    // corner's centre (100, 20), outside that arc. (1, 1) is outside the start's 20 px arc.
    const tight = roundedRectBorder(117, 3, 120, 40, half) // top-right, r 8
    expect(roundedRectBorder(117, 3, 120, 40, 20).inset).toBeLessThan(0)
    const round = roundedRectBorder(1, 1, 120, 40, half) // top-left, r 20
    expect(tight.inset).toBeGreaterThan(0)
    expect(round.inset).toBeLessThan(0)
    // the round end's normal points out along its arc; the tight corner's turns there too, 45°
    expect(round.nx).toBeLessThan(0)
    expect(round.ny).toBeLessThan(0)
    expect(Math.abs(tight.nx - tight.ny * -1)).toBeLessThan(1e-9)
  })

  it('one number is every corner: the same samples as the tuple of four', () => {
    for (const [x, y] of [[1, 1], [60, 1], [118, 38], [3, 20], [60, 20]]) {
      expect(roundedRectBorder(x!, y!, 120, 40, 12)).toEqual(roundedRectBorder(x!, y!, 120, 40, [12, 12, 12, 12]))
    }
  })

  it('radii clamp to half the smaller side; non-finite values are 0', () => {
    expect(cornerRadii([100, 8, Number.NaN, -3], 120, 40)).toEqual([20, 8, 0, 0])
    expect(clampShapeRadius(9999, 120, 40)).toBe(20)
    // corners that end up equal fold back to one number
    expect(clampShapeRadius([9999, 20, 30, 20], 120, 40)).toBe(20)
    expect(clampShapeRadius(half, 120, 40)).toEqual(half)
  })

  it('reads computed corners (px, %, a pair): one number when all agree', () => {
    expect(radiusFromCorners(['8px', '8px', '8px', '8px'], 120, 40)).toBe(8)
    expect(radiusFromCorners(['20px', '8px', '8px', '20px'], 120, 40)).toEqual([20, 8, 8, 20])
    expect(radiusFromCorners(['50%', '8px 4px', '', undefined], 120, 40)).toEqual([20, 8, 0, 0])
  })

  it('cache keys: a uniform shape keeps its plain number, mixed corners list all four', () => {
    expect(radiusKey(12)).toBe('12')
    expect(radiusKey([12, 12, 12, 12])).toBe('12')
    expect(radiusKey(half)).toBe('20/8/8/20')
  })

  it('the mask: a rect for one radius, a path through every corner otherwise', () => {
    expect(decodeURIComponent(shapeMaskUrl(120, 40, 12)!)).toContain('<rect width="120" height="40" rx="12" ry="12"/>')
    expect(roundedRectPath(120, 40, half)).toBe('M20 0H112A8 8 0 0 1 120 8V32A8 8 0 0 1 112 40H20A20 20 0 0 1 0 20V20A20 20 0 0 1 20 0Z')
    expect(decodeURIComponent(shapeMaskUrl(120, 40, half)!)).toContain(`<path d="${roundedRectPath(120, 40, half)}"/>`)
    // square corners are straight lines, not zero-radius arcs
    expect(roundedRectPath(10, 10, [0, 0, 0, 0])).toBe('M0 0H10L10 0V10L10 10H0L0 10V0L0 0Z')
    expect(shapeMaskUrl(0, 40, 4)).toBeNull()
  })

  it('the rim light follows the real outline: a tight corner is lit where a capsule would be empty', () => {
    const at = (map: Uint8ClampedArray, x: number, y: number) => map[(y * 120 + x) * 4 + 3]!
    const uniform = createRimLightMap({ width: 120, height: 40, radius: 20, bezel: 10 })
    const mixed = createRimLightMap({ width: 120, height: 40, radius: half, bezel: 10 })
    // pixel (116, 2), centre (116.5, 2.5): just inside the 8 px corner's arc, outside a 20 px one
    expect(at(uniform, 116, 2)).toBe(0)
    expect(at(mixed, 116, 2)).toBeGreaterThan(0)
    // the round end is unchanged
    expect(at(mixed, 1, 1)).toBe(at(uniform, 1, 1))
  })
})
