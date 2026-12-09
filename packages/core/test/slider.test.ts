import { describe, expect, it } from 'vitest'
import { closestThumb, moveRangeThumb, normalizeRange, sliderKeyTarget, snapToStep, thumbBounds, trackRatio } from '../src/forms/slider.ts'

const b = { min: 0, max: 100, step: 5 }

describe('slider maths', () => {
  it('snapToStep rounds to the step grid from min, clamps, and avoids float noise', () => {
    expect(snapToStep(12, b)).toBe(10)
    expect(snapToStep(13, b)).toBe(15)
    expect(snapToStep(-4, b)).toBe(0)
    expect(snapToStep(140, b)).toBe(100)
    expect(snapToStep(0.30000000000000004, { min: 0, max: 1, step: 0.1 })).toBe(0.3)
    expect(snapToStep(7, { min: 2, max: 12, step: 3 })).toBe(8) // grid starts at min: 2, 5, 8, 11
    expect(snapToStep(0.000015, { min: 0, max: 1, step: 1e-5 })).toBe(0.00002) // exponent notation
    expect(snapToStep(Number.NaN, b)).toBe(0)
    expect(snapToStep(42, { ...b, step: 0 })).toBe(42) // no grid
  })

  it('trackRatio maps a pointer to 0…1 from the inline start (RTL mirrored), clamped', () => {
    const rect = { left: 100, width: 200 }
    expect(trackRatio(150, rect)).toBe(0.25)
    expect(trackRatio(150, rect, true)).toBe(0.75)
    expect(trackRatio(0, rect)).toBe(0)
    expect(trackRatio(999, rect)).toBe(1)
    expect(trackRatio(150, { left: 0, width: 0 })).toBe(0)
  })

  it('sliderKeyTarget implements the APG key map (RTL flips Left/Right only)', () => {
    expect(sliderKeyTarget('ArrowRight', 50, b)).toBe(55)
    expect(sliderKeyTarget('ArrowRight', 50, b, true)).toBe(45)
    expect(sliderKeyTarget('ArrowLeft', 50, b, true)).toBe(55)
    expect(sliderKeyTarget('ArrowUp', 50, b, true)).toBe(55)
    expect(sliderKeyTarget('ArrowDown', 50, b)).toBe(45)
    expect(sliderKeyTarget('PageUp', 50, b)).toBe(60)
    expect(sliderKeyTarget('PageDown', 50, { min: 0, max: 10, step: 5 })).toBe(45) // at least one step
    expect(sliderKeyTarget('Home', 50, b)).toBe(0)
    expect(sliderKeyTarget('End', 50, b)).toBe(100)
    expect(sliderKeyTarget('a', 50, b)).toBeNull()
  })

  it('normalizeRange sorts, snaps and fills missing ends', () => {
    expect(normalizeRange([80, 20], b)).toEqual([20, 80])
    expect(normalizeRange([12, 999], b)).toEqual([10, 100])
    expect(normalizeRange(null, b)).toEqual([0, 100])
    expect(normalizeRange([30], b)).toEqual([30, 100])
  })

  it('closestThumb grabs the nearer thumb; collapsed thumbs split by press direction', () => {
    expect(closestThumb(10, [20, 80])).toBe(0)
    expect(closestThumb(70, [20, 80])).toBe(1)
    expect(closestThumb(50, [20, 80])).toBe(0) // tie → lower
    expect(closestThumb(60, [50, 50])).toBe(1)
    expect(closestThumb(40, [50, 50])).toBe(0)
    expect(closestThumb(50, [50, 50])).toBe(0)
  })

  it('moveRangeThumb never lets the thumbs cross and keeps minDistance', () => {
    expect(moveRangeThumb([20, 80], 0, 33, b)).toEqual([35, 80])
    expect(moveRangeThumb([20, 80], 0, 95, b)).toEqual([80, 80])
    expect(moveRangeThumb([20, 80], 1, 5, b)).toEqual([20, 20])
    expect(moveRangeThumb([20, 80], 0, 95, b, 10)).toEqual([70, 80])
    expect(moveRangeThumb([20, 80], 1, 5, b, 10)).toEqual([20, 30])
    expect(moveRangeThumb([20, 80], 1, 500, b)).toEqual([20, 100])
    expect(moveRangeThumb([0, 5], 0, 50, b, 50)).toEqual([0, 5]) // gap wider than the range: stays at min
  })

  it('thumbBounds: each thumb is limited by the other (for aria-valuemin / aria-valuemax)', () => {
    expect(thumbBounds([20, 80], 0, b)).toEqual([0, 80])
    expect(thumbBounds([20, 80], 1, b)).toEqual([20, 100])
    expect(thumbBounds([20, 80], 0, b, 10)).toEqual([0, 70])
    expect(thumbBounds([20, 80], 1, b, 10)).toEqual([30, 100])
  })
})
