import { describe, expect, it } from 'vitest'
import { dampingRatio, settleTime } from '../src/motion/spring.ts'
import { getSpring, motionCssVars, springTokenNames } from '../src/motion/tokens.ts'

describe('motion tokens', () => {
  it('effects springs never overshoot (damping ratio 1)', () => {
    for (const scheme of ['expressive', 'standard'] as const) {
      for (const name of springTokenNames.filter((n) => n.endsWith('effects'))) {
        expect(dampingRatio(getSpring(name, scheme))).toBeCloseTo(1, 10)
      }
    }
  })

  it('expressive spatial springs are bouncier than standard ones', () => {
    for (const speed of ['fast', 'default', 'slow'] as const) {
      const e = dampingRatio(getSpring(`${speed}-spatial`, 'expressive'))
      const s = dampingRatio(getSpring(`${speed}-spatial`, 'standard'))
      expect(e).toBeLessThan(s)
    }
  })

  it('fast < default < slow in stiffness for every scheme', () => {
    for (const scheme of ['expressive', 'standard'] as const) {
      for (const type of ['spatial', 'effects'] as const) {
        const f = getSpring(`fast-${type}`, scheme).stiffness
        const d = getSpring(`default-${type}`, scheme).stiffness
        const sl = getSpring(`slow-${type}`, scheme).stiffness
        expect(f).toBeGreaterThan(d)
        expect(d).toBeGreaterThan(sl)
        expect(settleTime(getSpring(`fast-${type}`, scheme))).toBeLessThanOrEqual(settleTime(getSpring(`slow-${type}`, scheme)))
      }
    }
  })

  it('emits CSS variables for every spring, easing and duration', () => {
    const vars = motionCssVars('expressive')
    for (const n of springTokenNames) {
      expect(vars[`--wk-spring-${n}`]).toMatch(/^linear\(/)
      expect(vars[`--wk-spring-${n}-duration`]).toMatch(/^\d+ms$/)
    }
    expect(vars['--wk-ease-emphasized-decelerate']).toBe('cubic-bezier(0.05, 0.7, 0.1, 1)')
    expect(vars['--wk-duration-medium2']).toBe('300ms')
    expect(vars['--wk-duration-extra-long1']).toBe('700ms')
  })
})
