import { describe, expect, it } from 'vitest'
import { logicalScroll, slideCenterTarget, slidePageTarget, slideRevealTarget } from '../src/index.ts'

// Ten 100 px items with 10 px gaps: item i spans [110i, 110i + 100]. Content 1090 px.
const items = Array.from({ length: 10 }, (_, i) => ({ start: i * 110, end: i * 110 + 100 }))
const SIZE = 350
const MAX = 1090 - SIZE // 740

describe('slidePageTarget', () => {
  it('forward: the first item cut off at the end becomes the first fully in view, clear of the fade', () => {
    // view [0, 350]: item 3 [330, 430] is cut → scroll to 330 − 16
    expect(slidePageTarget(items, 0, SIZE, MAX, 1, 16)).toBe(314)
    expect(slidePageTarget(items, 0, SIZE, MAX, 1)).toBe(330)
  })
  it('back: the last item cut off at the start becomes the last fully in view', () => {
    // view [400, 750]: item 3 [330, 430] is cut at the start → its end at the view end: 430 − 350 + 16
    expect(slidePageTarget(items, 400, SIZE, MAX, -1, 16)).toBe(96)
  })
  it('clamps to the ends', () => {
    expect(slidePageTarget(items, 700, SIZE, MAX, 1, 16)).toBe(MAX)
    expect(slidePageTarget(items, 50, SIZE, MAX, -1, 16)).toBe(0)
    expect(slidePageTarget(items, MAX, SIZE, MAX, 1, 16)).toBe(MAX)
    expect(slidePageTarget(items, 0, SIZE, MAX, -1, 16)).toBe(0)
  })
  it('an item exactly at the edge is not "cut off" (sub-pixel rounding)', () => {
    // view [0, 319.8]: item 2 overshoots the edge by 0.2 px (rounding) — still in view → the next cut item is 3
    expect(slidePageTarget(items, 0, 319.8, MAX, 1)).toBe(330)
    // and back: view [440.2, 760]: item 4 starts 0.2 px before the view — in view → item 3 is the cut one
    expect(slidePageTarget(items, 440.2, 319.8, MAX, -1)).toBeCloseTo(430 - 319.8, 6)
  })
  it('an item wider than the viewport still makes progress: one viewport less the inset', () => {
    const wide = [{ start: 0, end: 1000 }, { start: 1010, end: 1110 }]
    expect(slidePageTarget(wide, 100, 300, 810, 1, 16)).toBe(384)
    expect(slidePageTarget(wide, 500, 300, 810, -1, 16)).toBe(216)
  })
  it('every forward page strictly advances until the end (no stuck states)', () => {
    let pos = 0
    const seen = [pos]
    while (pos < MAX) {
      const next = slidePageTarget(items, pos, SIZE, MAX, 1, 16)
      expect(next).toBeGreaterThan(pos)
      pos = next
      seen.push(pos)
    }
    expect(seen.length).toBeLessThan(6)
    while (pos > 0) {
      const prev = slidePageTarget(items, pos, SIZE, MAX, -1, 16)
      expect(prev).toBeLessThan(pos)
      pos = prev
    }
  })
})

describe('slideCenterTarget / slideRevealTarget', () => {
  it('centres an item, clamped', () => {
    expect(slideCenterTarget(items[5]!, SIZE, MAX)).toBe(550 + 50 - 175)
    expect(slideCenterTarget(items[0]!, SIZE, MAX)).toBe(0)
    expect(slideCenterTarget(items[9]!, SIZE, MAX)).toBe(MAX)
  })
  it('reveals with the least movement, keeping the fade clear; no move when already in view', () => {
    expect(slideRevealTarget(items[1]!, 0, SIZE, MAX, 16)).toBe(0)
    expect(slideRevealTarget(items[3]!, 0, SIZE, MAX, 16)).toBe(430 + 16 - SIZE) // cut at the end
    expect(slideRevealTarget(items[2]!, 300, SIZE, MAX, 16)).toBe(220 - 16) // cut at the start
    expect(slideRevealTarget(items[2]!, 210, SIZE, MAX, 16)).toBe(204) // under the start fade
  })
  it('an item wider than the view aligns its start', () => {
    expect(slideRevealTarget({ start: 500, end: 1000 }, 0, 300, 1000, 16)).toBe(484)
  })
})

it('logicalScroll: RTL scrollLeft runs 0 → negative', () => {
  expect(logicalScroll(-120, true)).toBe(120)
  expect(logicalScroll(120, false)).toBe(120)
  expect(logicalScroll(logicalScroll(-40, true), true)).toBe(-40)
})
