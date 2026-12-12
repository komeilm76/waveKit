import { describe, expect, it } from 'vitest'
import { computePosition, layoutRect, parsePlacement } from '../src/dom/position.ts'

const viewport = { x: 0, y: 0, width: 400, height: 800 }
const anchor = { x: 100, y: 100, width: 100, height: 40 }
const menu = { width: 160, height: 200 }

describe('computePosition', () => {
  it('parses placements', () => {
    expect(parsePlacement('bottom')).toEqual({ side: 'bottom', align: 'center' })
    expect(parsePlacement('top-start')).toEqual({ side: 'top', align: 'start' })
  })

  it('places below, centred, with offset', () => {
    const r = computePosition(anchor, menu, viewport, { placement: 'bottom', offset: 8 })
    expect(r).toMatchObject({ side: 'bottom', y: 148, x: 70 })
  })

  it('aligns start / end', () => {
    expect(computePosition(anchor, menu, viewport, { placement: 'bottom-start' }).x).toBe(100)
    expect(computePosition(anchor, menu, viewport, { placement: 'bottom-end' }).x).toBe(40)
  })

  describe('cover (iOS 26 menus open over their button)', () => {
    it('lays the surface over the anchor: bottom-start shares its top-start corner, offset ignored', () => {
      const r = computePosition(anchor, menu, viewport, { placement: 'bottom-start', cover: true, offset: 8 })
      expect(r).toMatchObject({ side: 'bottom', x: 100, y: 100 })
      // The space counts from the anchor's top edge, not its bottom.
      expect(r.maxHeight).toBe(800 - 100 - 8)
    })
    it('bottom-end shares the top-end corner; centred covers the middle', () => {
      expect(computePosition(anchor, menu, viewport, { placement: 'bottom-end', cover: true })).toMatchObject({ x: 40, y: 100 })
      expect(computePosition(anchor, menu, viewport, { placement: 'bottom', cover: true })).toMatchObject({ x: 70, y: 100 })
    })
    it('near the bottom it flips: the surface ends on the anchor\'s bottom edge and grows upwards', () => {
      const low = { ...anchor, y: 700 }
      const r = computePosition(low, menu, viewport, { placement: 'bottom-start', cover: true })
      expect(r).toMatchObject({ side: 'top', x: 100, y: 740 - 200 })
      expect(r.maxHeight).toBe(740 - 8)
    })
    it('stays below when the menu fits from the anchor\'s top (more room than beside it)', () => {
      // 210 px from the anchor's top to the padding: a beside-placement (8 px gap under the
      // 40 px anchor) would have flipped; covering, the 200 px menu fits.
      const a = { ...anchor, y: 582 }
      expect(computePosition(a, menu, viewport, { placement: 'bottom-start', cover: true }).side).toBe('bottom')
      expect(computePosition(a, menu, viewport, { placement: 'bottom-start' }).side).toBe('top')
    })
    it('a side placement covers along x (right-start: the surface starts at the anchor\'s left edge)', () => {
      expect(computePosition(anchor, menu, viewport, { placement: 'right-start', cover: true })).toMatchObject({ side: 'right', x: 100, y: 100 })
    })
    it('origin points at the anchor centre (the morph grows out of the button)', () => {
      expect(computePosition(anchor, menu, viewport, { placement: 'bottom-start', cover: true }).origin).toBe('50px 20px')
      expect(computePosition({ ...anchor, y: 700 }, menu, viewport, { placement: 'bottom-start', cover: true }).origin).toBe('50px 180px')
    })
    it('is still shifted inside the viewport', () => {
      const edge = { ...anchor, x: 350, width: 40 }
      expect(computePosition(edge, menu, viewport, { placement: 'bottom-start', cover: true }).x).toBe(400 - 8 - 160)
    })
  })

  it('flips to the top when there is no room below', () => {
    const low = { ...anchor, y: 700 }
    const r = computePosition(low, menu, viewport, { placement: 'bottom' })
    expect(r.side).toBe('top')
    expect(r.y).toBe(700 - 8 - 200)
    expect(r.placement).toBe('top')
  })

  it('does not flip when the other side is even smaller', () => {
    const tiny = { x: 0, y: 0, width: 400, height: 300 }
    const mid = { ...anchor, y: 120 } // 132 px below, 112 above
    expect(computePosition(mid, menu, tiny, { placement: 'bottom' }).side).toBe('bottom')
  })

  it('reports maxHeight so long lists can scroll', () => {
    const r = computePosition({ ...anchor, y: 600 }, { width: 160, height: 900 }, viewport, { placement: 'bottom' })
    expect(r.side).toBe('top')
    expect(r.maxHeight).toBe(600 - 8 - 8)
    expect(r.y).toBe(8) // pinned to the viewport edge
  })

  it('shifts along the cross axis to stay inside the viewport', () => {
    const edge = { ...anchor, x: 360, width: 30 }
    const r = computePosition(edge, menu, viewport, { placement: 'bottom', padding: 8 })
    expect(r.x).toBe(400 - 8 - 160)
    const left = computePosition({ ...anchor, x: 0, width: 20 }, menu, viewport, { placement: 'bottom' })
    expect(left.x).toBe(8)
  })

  it('matchWidth makes the surface at least as wide as the anchor', () => {
    const wide = { ...anchor, width: 300, x: 50 }
    const r = computePosition(wide, { width: 120, height: 100 }, viewport, { placement: 'bottom-start', matchWidth: true })
    expect(r.width).toBe(300)
  })

  it('side placements flip horizontally and shift vertically', () => {
    const r = computePosition({ x: 330, y: 10, width: 40, height: 40 }, { width: 120, height: 100 }, viewport, { placement: 'right' })
    expect(r.side).toBe('left')
    expect(r.x).toBe(330 - 8 - 120)
    expect(r.y).toBe(8)
  })

  it('transform-origin points back at the anchor', () => {
    const below = computePosition(anchor, menu, viewport, { placement: 'bottom-start' })
    expect(below.origin).toBe('50px 0px')
    const above = computePosition({ ...anchor, y: 700 }, menu, viewport, { placement: 'bottom-start' })
    expect(above.origin).toBe('50px 200px')
  })

  it('respects a viewport offset (visual viewport scrolled by pinch-zoom)', () => {
    const vv = { x: 0, y: 500, width: 400, height: 300 }
    const r = computePosition({ ...anchor, y: 520 }, menu, vv, { placement: 'top' })
    expect(r.side).toBe('bottom') // only 4 px above inside the visual viewport
  })
})

describe('layoutRect', () => {
  const el = (drawn: { left: number; top: number; width: number; height: number }, layout?: { w: number; h: number }) =>
    ({
      getBoundingClientRect: () => drawn,
      offsetWidth: layout?.w,
      offsetHeight: layout?.h,
    }) as unknown as Element

  it('undoes a scale about the centre (a pressed button measures as at rest)', () => {
    // 100 × 40 at (24, 24), drawn at scale(0.96): 96 × 38.4 at (26, 24.8)
    expect(layoutRect(el({ left: 26, top: 24.8, width: 96, height: 38.4 }, { w: 100, h: 40 }))).toEqual({ x: 24, y: 24, width: 100, height: 40 })
  })

  it('without layout sizes (SVG, or no layout) it is the drawn rect', () => {
    expect(layoutRect(el({ left: 5, top: 6, width: 7, height: 8 }))).toEqual({ x: 5, y: 6, width: 7, height: 8 })
  })
})
