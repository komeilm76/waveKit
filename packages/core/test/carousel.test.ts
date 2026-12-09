import { describe, expect, it } from 'vitest'
import {
  carouselArrangement,
  carouselContentSize,
  carouselFrames,
  carouselIndexAt,
  carouselMaskAt,
  carouselScrollFor,
  type CarouselItemFrame,
} from '../src/dom/carousel.ts'

/** Visible masks [start, end] at a scroll offset, clipped to the viewport, in order. */
function visible(frames: CarouselItemFrame[], a: ReturnType<typeof carouselArrangement>, scroll: number) {
  return frames
    .map((f, i) => {
      const start = a.pad + i * a.step - scroll + f.offset
      return { i, start, end: start + f.size, size: f.size }
    })
    .filter((m) => m.end > 0.5 && m.start < a.size - 0.5)
}

describe('carousel arrangement', () => {
  it('multi-browse fills the viewport exactly: n·L + M + S + (n+1)·gap = W, with S ≤ M ≤ L', () => {
    for (const W of [320, 390, 600, 840, 1200]) {
      const a = carouselArrangement('multi-browse', { size: W, itemSize: 240, gap: 8 })
      const sizes = a.keylines.slice(1, -1).map((k) => k.size) // drop the two offscreen keylines
      const large = sizes.filter((s) => Math.abs(s - a.large) < 0.01)
      const [m, s] = sizes.slice(large.length)
      expect(large.length).toBeGreaterThanOrEqual(1)
      expect(m!).toBeGreaterThanOrEqual(a.small - 1e-9)
      expect(m!).toBeLessThanOrEqual(a.large + 1e-9)
      expect(s).toBe(a.small)
      expect(large.length * a.large + m! + s! + (large.length + 1) * a.gap).toBeCloseTo(W, 6)
    }
  })

  it('small size is clamped to 40–56 px', () => {
    expect(carouselArrangement('hero', { size: 400, smallSize: 10 }).small).toBe(40)
    expect(carouselArrangement('hero', { size: 400, smallSize: 99 }).small).toBe(56)
  })

  it('unknown size (SSR) and unmasked layouts use uniform preferred sizes', () => {
    const ssr = carouselArrangement('multi-browse', { size: 0, itemSize: 200 })
    expect(ssr.keylines).toEqual([])
    expect(carouselFrames(ssr, 3, 0).every((f) => f.offset === 0 && f.size === 200)).toBe(true)
    expect(carouselArrangement('uncontained', { size: 800, itemSize: 180 }).large).toBe(180)
    expect(carouselArrangement('full-screen', { size: 500 }).large).toBe(500)
  })
})

describe('carousel frames', () => {
  it('multi-browse at rest: large items first, then medium, then small; masks never overlap', () => {
    const a = carouselArrangement('multi-browse', { size: 600, itemSize: 240 })
    const v = visible(carouselFrames(a, 10, 0), a, 0)
    expect(v[0]!.size).toBeCloseTo(a.large)
    expect(v[v.length - 1]!.size).toBeCloseTo(a.small)
    expect(v[v.length - 1]!.end).toBeCloseTo(a.size)
    for (let i = 1; i < v.length; i++) expect(v[i]!.start).toBeGreaterThanOrEqual(v[i - 1]!.end + a.gap - 1e-6)
  })

  it('masks stay ordered, non-overlapping and inside a gap of each other at every scroll offset', () => {
    for (const [layout, align] of [['multi-browse', 'start'], ['hero', 'start'], ['hero', 'center']] as const) {
      const a = carouselArrangement(layout, { size: 412, itemSize: 180, align })
      const count = 9
      const max = carouselContentSize(a, count) - a.size
      for (let s = 0; s <= max; s += 7) {
        const frames = carouselFrames(a, count, s)
        const all = frames.map((f, i) => a.pad + i * a.step - s + f.offset)
        for (let i = 1; i < count; i++) expect(all[i]!, `${layout}/${align} @${s}`).toBeGreaterThanOrEqual(all[i - 1]! + frames[i - 1]!.size + a.gap - 0.01)
        for (const f of frames) {
          expect(f.size).toBeGreaterThanOrEqual(a.small - 0.01)
          expect(f.size).toBeLessThanOrEqual(a.large + 0.01)
        }
      }
    }
  })

  it('at the end of the scroll the arrangement mirrors: the last item is large, a small one leads', () => {
    const a = carouselArrangement('multi-browse', { size: 600, itemSize: 240 })
    const count = 10
    const max = carouselContentSize(a, count) - a.size
    const v = visible(carouselFrames(a, count, max), a, max)
    expect(v[v.length - 1]!.i).toBe(count - 1)
    expect(v[v.length - 1]!.size).toBeCloseTo(a.large)
    expect(v[v.length - 1]!.end).toBeCloseTo(a.size)
    expect(v[0]!.size).toBeCloseTo(a.small)
    expect(v[0]!.start).toBeCloseTo(0)
  })

  it('hero start: [L S] at rest; centred hero: [S L S] with the focal item centred', () => {
    const h = carouselArrangement('hero', { size: 400 })
    const v = visible(carouselFrames(h, 5, 0), h, 0)
    expect(v.map((m) => Math.round(m.size))).toEqual([Math.round(h.large), h.small])
    const c = carouselArrangement('hero', { size: 400, align: 'center' })
    const vc = visible(carouselFrames(c, 5, c.step), c, c.step)
    expect(vc.map((m) => Math.round(m.size))).toEqual([c.small, Math.round(c.large), c.small])
    expect(vc[1]!.start + vc[1]!.size / 2).toBeCloseTo(200)
  })

  it('progress is 1 for large masks and 0 for small ones', () => {
    const a = carouselArrangement('hero', { size: 400 })
    const f = carouselFrames(a, 3, 0)
    expect(f[0]!.progress).toBe(1)
    expect(f[1]!.progress).toBe(0)
  })

  it('when everything fits there is no masking', () => {
    const a = carouselArrangement('multi-browse', { size: 1200, itemSize: 240 })
    expect(carouselFrames(a, 2, 0).every((f) => f.offset === 0 && f.size === a.large)).toBe(true)
  })

  it('keyline interpolation is linear between keylines and 1:1 beyond them', () => {
    const k = [
      { u: 0, left: 0, size: 100 },
      { u: 100, left: 110, size: 50 },
    ]
    expect(carouselMaskAt(k, 50, 100)).toEqual({ left: 55, size: 75 })
    expect(carouselMaskAt(k, -30, 100)).toEqual({ left: -30, size: 100 })
    expect(carouselMaskAt(k, 130, 100)).toEqual({ left: 140, size: 50 })
  })
})

describe('carousel scrolling helpers', () => {
  it('scroll target and index round-trip, clamped to the range', () => {
    const a = carouselArrangement('hero', { size: 400 })
    const count = 6
    const max = carouselContentSize(a, count) - a.size
    expect(carouselScrollFor(a, count, 2)).toBeCloseTo(2 * a.step)
    expect(carouselIndexAt(a, count, 2 * a.step)).toBe(2)
    expect(carouselScrollFor(a, count, 99)).toBeCloseTo(max)
    expect(carouselScrollFor(a, count, -3)).toBe(0)
    expect(carouselIndexAt(a, count, max)).toBe(count - 1)
    expect(carouselIndexAt(a, 0, 0)).toBe(0)
  })
})
