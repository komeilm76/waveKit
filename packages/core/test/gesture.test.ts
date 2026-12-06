import { describe, expect, it } from 'vitest'
import { createVelocityTracker, rubberBand, shouldDismiss } from '../src/dom/gesture.ts'

describe('gesture helpers', () => {
  it('velocity uses only the recent window', () => {
    const v = createVelocityTracker(100)
    v.add(0, 0)
    v.add(10, 500) // slow drag…
    v.add(20, 550)
    v.add(80, 600) // …ending in a flick
    expect(v.velocity()).toBeCloseTo(70 / 100, 5)
    v.reset()
    expect(v.velocity()).toBe(0)
  })
  it('dismisses by distance or by flick, never by a flick back', () => {
    expect(shouldDismiss(130, 400, 0)).toBe(true)
    expect(shouldDismiss(50, 400, 1)).toBe(true)
    expect(shouldDismiss(50, 400, 0.2)).toBe(false)
    expect(shouldDismiss(150, 400, -1)).toBe(false)
    expect(shouldDismiss(-150, 400, -0.1)).toBe(true)
    expect(shouldDismiss(0, 400, 5)).toBe(false)
    expect(shouldDismiss(3, 400, 5)).toBe(false)
  })
  it('rubber band grows sub-linearly', () => {
    expect(rubberBand(100)).toBe(20)
    expect(rubberBand(-25)).toBe(-10)
  })
})
