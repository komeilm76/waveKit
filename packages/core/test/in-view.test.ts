// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { inViewThresholds, meetsInView } from '../src/dom/in-view.ts'

const entry = (ratio: number, visibleHeight: number, rootHeight = 800, isIntersecting = ratio > 0) =>
  ({ isIntersecting, intersectionRatio: ratio, intersectionRect: { height: visibleHeight }, rootBounds: { height: rootHeight } }) as unknown as IntersectionObserverEntry

describe('in-view rule', () => {
  it('amount 0: any overlap counts; nothing counts when not intersecting', () => {
    expect(meetsInView(entry(0.001, 1), 0)).toBe(true)
    expect(meetsInView(entry(0, 0, 800, false), 0)).toBe(false)
  })

  it('a sliver is not "in view" at amount 0.5, even though the observer reports it as intersecting', () => {
    expect(meetsInView(entry(0.05, 10), 0.5)).toBe(false)
    expect(meetsInView(entry(0.5, 100), 0.5)).toBe(true)
  })

  it('an element taller than the viewport counts once it covers `amount` of the viewport', () => {
    // 4000 px tall in an 800 px viewport: at most 20 % of it is ever visible, so amount 0.5 was unreachable
    expect(meetsInView(entry(0.1, 400), 0.5)).toBe(true)
    expect(meetsInView(entry(0.05, 200), 0.5)).toBe(false)
  })

  it('thresholds include the tall-element ratio, so the observer actually fires there', () => {
    const el = document.createElement('div')
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ height: 4000 } as DOMRect)
    vi.stubGlobal('innerHeight', 800)
    expect(inViewThresholds(el, 0.5)).toEqual([0, 0.1, 0.5])
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ height: 200 } as DOMRect)
    expect(inViewThresholds(el, 0.5)).toEqual([0, 0.5])
    expect(inViewThresholds(el, 0)).toEqual([0])
    vi.unstubAllGlobals()
  })
})
