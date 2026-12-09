// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  canHover,
  isBrowser,
  isCoarsePointer,
  matches,
  prefersReducedMotion,
  supportsSvgBackdropFilter,
  uid,
} from '../src/utils/env.ts'
import { clamp, lerp, mapRange, round, smootherstep } from '../src/utils/math.ts'

describe('math utils', () => {
  it('clamp keeps values in the inclusive range', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(11, 0, 10)).toBe(10)
    expect(clamp(0, 0, 0)).toBe(0)
  })

  it('lerp interpolates and extrapolates linearly', () => {
    expect(lerp(10, 20, 0)).toBe(10)
    expect(lerp(10, 20, 1)).toBe(20)
    expect(lerp(10, 20, 0.25)).toBe(12.5)
    expect(lerp(10, 20, 2)).toBe(30)
  })

  it('mapRange re-maps unclamped, handles reversed ranges and a degenerate input range', () => {
    expect(mapRange(5, 0, 10, 0, 100)).toBe(50)
    expect(mapRange(15, 0, 10, 0, 100)).toBe(150)
    expect(mapRange(2, 0, 10, 100, 0)).toBe(80)
    expect(mapRange(3, 4, 4, 7, 9)).toBe(7) // no division by zero
  })

  it('smootherstep is a clamped, monotonic S-curve with flat ends', () => {
    expect(smootherstep(-1)).toBe(0)
    expect(smootherstep(0)).toBe(0)
    expect(smootherstep(0.5)).toBe(0.5)
    expect(smootherstep(1)).toBe(1)
    expect(smootherstep(2)).toBe(1)
    let prev = 0
    for (let t = 0.05; t <= 1; t += 0.05) {
      const v = smootherstep(t)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
    expect(smootherstep(0.01)).toBeLessThan(0.001) // C2: starts flat
  })

  it('round removes floating noise at the requested precision', () => {
    expect(round(0.1 + 0.2)).toBe(0.3)
    expect(round(1.23456, 2)).toBe(1.23)
    expect(round(1.5, 0)).toBe(2)
  })
})

describe('environment utils', () => {
  const setMedia = (q: string, m: boolean) => (window as unknown as { __setMedia: (q: string, m: boolean) => void }).__setMedia(q, m)
  const originalUA = navigator.userAgent
  const setUA = (ua: string, brands?: Array<{ brand: string }>) => {
    Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true })
    Object.defineProperty(navigator, 'userAgentData', { value: brands ? { brands } : undefined, configurable: true })
  }
  afterEach(() => setUA(originalUA))

  it('media helpers read matchMedia', async () => {
    await import('../../../test/support/jsdom.ts')
    expect(isBrowser).toBe(true)
    expect(matches('(min-width: 1px)')).toBe(false)
    setMedia('(prefers-reduced-motion: reduce)', true)
    setMedia('(hover: hover) and (pointer: fine)', true)
    setMedia('(pointer: coarse)', true)
    expect(prefersReducedMotion()).toBe(true)
    expect(canHover()).toBe(true)
    expect(isCoarsePointer()).toBe(true)
    setMedia('(prefers-reduced-motion: reduce)', false)
    setMedia('(hover: hover) and (pointer: fine)', false)
    setMedia('(pointer: coarse)', false)
    expect(prefersReducedMotion()).toBe(false)
    expect(canHover()).toBe(false)
    expect(isCoarsePointer()).toBe(false)
  })

  it('matches() is false when matchMedia is unavailable', () => {
    const original = window.matchMedia
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true, writable: true })
    try {
      expect(matches('(pointer: coarse)')).toBe(false)
    } finally {
      Object.defineProperty(window, 'matchMedia', { value: original, configurable: true, writable: true })
    }
  })

  it.each([
    ['Chrome desktop', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', undefined, true],
    ['Edge via UA-CH brands', 'Mozilla/5.0', [{ brand: 'Not A;Brand' }, { brand: 'Microsoft Edge' }], true],
    ['Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', undefined, false],
    ['Firefox', 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', undefined, false],
    // Chrome on iOS is WebKit underneath: no SVG backdrop filters.
    ['Chrome on iOS', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1', undefined, false],
  ] as const)('supportsSvgBackdropFilter: %s → %s', (_name, ua, brands, expected) => {
    setUA(ua, brands as Array<{ brand: string }> | undefined)
    expect(supportsSvgBackdropFilter()).toBe(expected)
  })

  it('uid is deterministic, prefixed and unique', () => {
    const a = uid()
    const b = uid('field')
    expect(a).toMatch(/^wk-[0-9a-z]+$/)
    expect(b).toMatch(/^field-[0-9a-z]+$/)
    expect(new Set([a, b, uid(), uid()]).size).toBe(4)
  })
})
