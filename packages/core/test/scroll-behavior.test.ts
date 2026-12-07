import { describe, expect, it } from 'vitest'
import { initialBarScrollState, nextBarScrollState } from '../src/dom/scroll-behavior.ts'

const run = (ys: number[], o = {}) => ys.reduce((s, y) => nextBarScrollState(s, y, o), initialBarScrollState())

describe('bar scroll behaviour', () => {
  it('hides after scrolling down past the threshold, reveals after scrolling up past it', () => {
    expect(run([50, 60]).hidden).toBe(false) // inside the top zone
    expect(run([80, 90]).hidden).toBe(true) // 90 px down in one direction
    expect(run([100, 200]).hidden).toBe(true)
    expect(run([100, 300, 290]).hidden).toBe(true) // small jitter up
    expect(run([100, 300, 270]).hidden).toBe(false)
  })
  it('direction changes reset the accumulator (no flicker)', () => {
    const s = run([100, 300, 290, 300, 290, 300])
    expect(s.hidden).toBe(true)
    expect(Math.abs(s.acc)).toBeLessThanOrEqual(10)
  })
  it('always visible near the top; overscroll is ignored', () => {
    expect(run([100, 400, 30]).hidden).toBe(false)
    expect(run([-50]).y).toBe(0)
  })
  it('elevation and collapse progress', () => {
    expect(run([0]).elevated).toBe(false)
    expect(run([1]).elevated).toBe(true)
    expect(run([56], { collapseRange: 112 }).progress).toBe(0.5)
    expect(run([500], { collapseRange: 112 }).progress).toBe(1)
  })
})
