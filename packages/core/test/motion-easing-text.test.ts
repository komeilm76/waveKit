import { afterEach, describe, expect, it, vi } from 'vitest'
import { cubicBezier, graphemes, parseEasing, splitText } from '../src/index.ts'

describe('cubicBezier / parseEasing', () => {
  it('matches the CSS keywords at known points and clamps the ends', () => {
    const ease = parseEasing('ease')
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(-1)).toBe(0)
    expect(ease(2)).toBe(1)
    expect(ease(0.5)).toBeCloseTo(0.8024, 3) // browser value for ease at 50 %
    expect(parseEasing('ease-in')(0.5)).toBeCloseTo(0.3153, 3)
    expect(parseEasing('ease-out')(0.5)).toBeCloseTo(0.6847, 3)
    expect(parseEasing('ease-in-out')(0.5)).toBeCloseTo(0.5, 5)
  })
  it('parses cubic-bezier(), token names and linear; unknown input falls back to linear', () => {
    expect(parseEasing('cubic-bezier(0, 0, 1, 1)')(0.3)).toBeCloseTo(0.3, 5)
    expect(parseEasing(' linear ')(0.42)).toBe(0.42)
    const emphasized = parseEasing('emphasizedAccelerate')
    expect(emphasized(0.5)).toBeLessThan(0.5) // accelerate: slow start
    expect(parseEasing('cubic-bezier(a, b, c, d)')(0.3)).toBe(0.3)
    expect(parseEasing('steps(4)')(0.3)).toBe(0.3)
  })
  it('falls back to bisection where Newton stalls (flat slope)', () => {
    const f = cubicBezier(1, 0, 0, 1) // x'(t) = 0 at t = 0.5
    expect(f(0.5)).toBeCloseTo(0.5, 4)
    for (let x = 0.05; x < 1; x += 0.1) expect(f(x)).toBeGreaterThanOrEqual(0)
    expect(f(0.25)).toBeLessThan(f(0.75))
  })
})

describe('graphemes / splitText', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('keeps emoji families and combining marks intact', () => {
    expect(graphemes('👩‍👩‍👧e\u0301')).toEqual(['👩‍👩‍👧', 'e\u0301'])
  })
  it('falls back to code points without Intl.Segmenter', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
    expect(graphemes('a😀b')).toEqual(['a', '😀', 'b'])
  })
  it('indexes words and characters globally, preserving whitespace runs', () => {
    const t = splitText('  Hi  there ')
    expect(t.map((x) => [x.type, x.text, x.index, x.charOffset])).toEqual([
      ['space', '  ', 0, 0],
      ['word', 'Hi', 0, 0],
      ['space', '  ', 0, 2],
      ['word', 'there', 1, 2],
      ['space', ' ', 1, 7],
    ])
    expect(splitText('')).toEqual([])
  })
})
