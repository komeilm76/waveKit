import { describe, expect, it } from 'vitest'
import {
  SpringSimulation,
  dampingRatio,
  fromBounce,
  fromDampingRatio,
  settleTime,
  springProgress,
  springToCss,
  stepSpring,
} from '../src/motion/spring.ts'

describe('spring physics', () => {
  it('converts a damping ratio to a damping coefficient and back', () => {
    const s = fromDampingRatio(0.8, 380)
    expect(dampingRatio(s)).toBeCloseTo(0.8, 10)
    expect(s.damping).toBeCloseTo(2 * 0.8 * Math.sqrt(380), 10)
  })

  it('starts at 0 and settles at 1 for every damping regime', () => {
    for (const ratio of [0.3, 1, 2]) {
      const s = fromDampingRatio(ratio, 400)
      expect(springProgress(s, 0)).toBeCloseTo(0, 10)
      expect(springProgress(s, 5)).toBeCloseTo(1, 3)
    }
  })

  it('overshoots only when under-damped', () => {
    const peak = (ratio: number) => {
      const s = fromDampingRatio(ratio, 400)
      let max = 0
      for (let t = 0; t < 2; t += 0.001) max = Math.max(max, springProgress(s, t))
      return max
    }
    expect(peak(0.5)).toBeGreaterThan(1.1)
    expect(peak(1)).toBeLessThanOrEqual(1 + 1e-9)
    expect(peak(1.5)).toBeLessThanOrEqual(1 + 1e-9)
  })

  it('analytic steps are frame-rate independent (1 big step == many small steps)', () => {
    const s = fromDampingRatio(0.6, 800)
    const big = stepSpring(s, { displacement: -1, velocity: 3 }, 0.1)
    let small = { displacement: -1, velocity: 3 }
    for (let i = 0; i < 100; i++) small = stepSpring(s, small, 0.001)
    expect(small.displacement).toBeCloseTo(big.displacement, 9)
    expect(small.velocity).toBeCloseTo(big.velocity, 7)
  })

  it('stiffer springs settle faster', () => {
    expect(settleTime(fromDampingRatio(1, 1600))).toBeLessThan(settleTime(fromDampingRatio(1, 200)))
  })

  it('fromBounce(bounce=0) is critically damped and bounce>0 is under-damped', () => {
    expect(dampingRatio(fromBounce({ duration: 0.4, bounce: 0 }))).toBeCloseTo(1, 10)
    expect(dampingRatio(fromBounce({ duration: 0.4, bounce: 0.3 }))).toBeCloseTo(0.7, 10)
    expect(dampingRatio(fromBounce({ duration: 0.4, bounce: -0.5 }))).toBeGreaterThan(1)
  })
})

describe('springToCss', () => {
  it('produces a valid CSS linear() easing that starts at 0 and ends at 1', () => {
    const { easing, duration, points } = springToCss(fromDampingRatio(0.6, 800))
    expect(easing.startsWith('linear(0, ')).toBe(true)
    expect(easing.endsWith(', 1)')).toBe(true)
    expect(duration).toBeGreaterThan(100)
    expect(duration).toBeLessThan(2000)
    expect(points).toBeLessThan(60) // simplified, compact output
  })

  it('stops are strictly increasing in time', () => {
    const { easing } = springToCss(fromDampingRatio(0.4, 300))
    const pct = [...easing.matchAll(/ (\d+(?:\.\d+)?)%/g)].map((m) => Number(m[1]))
    for (let i = 1; i < pct.length; i++) expect(pct[i]!).toBeGreaterThan(pct[i - 1]!)
  })

  it('reproduces the analytic curve within tolerance', () => {
    const cfg = fromDampingRatio(0.7, 500)
    const { easing, duration } = springToCss(cfg, { tolerance: 0.002 })
    const stops = easing
      .slice(7, -1)
      .split(', ')
      .map((s, i, arr) => {
        const [v, p] = s.split(' ')
        return { v: Number(v), t: p ? Number(p.replace('%', '')) / 100 : i === 0 ? 0 : i === arr.length - 1 ? 1 : NaN }
      })
    // Evaluate the piecewise-linear easing at a few probes and compare to physics.
    for (const probe of [0.1, 0.25, 0.5, 0.75]) {
      const j = stops.findIndex((s) => s.t >= probe)
      const a = stops[j - 1]!
      const b = stops[j]!
      const approx = a.v + ((b.v - a.v) * (probe - a.t)) / (b.t - a.t)
      expect(Math.abs(approx - springProgress(cfg, probe * (duration / 1000)))).toBeLessThan(0.01)
    }
  })
})

describe('SpringSimulation', () => {
  it('moves toward the target and comes to rest exactly on it', () => {
    const sim = new SpringSimulation(fromDampingRatio(0.8, 380), 0)
    sim.setTarget(100)
    let frames = 0
    while (sim.step(1 / 60) && frames < 600) frames++
    expect(sim.position).toBe(100)
    expect(sim.velocity).toBe(0)
    expect(frames).toBeLessThan(120)
  })

  it('preserves velocity when retargeted mid-flight', () => {
    const sim = new SpringSimulation(fromDampingRatio(0.8, 380), 0)
    sim.setTarget(100)
    for (let i = 0; i < 5; i++) sim.step(1 / 60)
    const v = sim.velocity
    sim.setTarget(-50)
    expect(sim.velocity).toBe(v)
    expect(v).toBeGreaterThan(0)
  })

  it('jumpTo teleports and stops', () => {
    const sim = new SpringSimulation(fromDampingRatio(0.8, 380), 0)
    sim.setTarget(10)
    sim.step(0.016)
    sim.jumpTo(42)
    expect(sim.position).toBe(42)
    expect(sim.isAtRest()).toBe(true)
  })
})
