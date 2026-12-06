import { describe, expect, it } from 'vitest'
import { computePosition, parsePlacement } from '../src/dom/position.ts'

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
