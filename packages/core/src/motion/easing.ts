/**
 * Easing evaluation in JS — needed to *sample* a running CSS/WAAPI animation (to interrupt it
 * from exactly where it is) and to build sampled keyframes.
 */
import { easings } from './tokens.ts'

/** Cubic-bézier evaluator (same maths as the browser: solve x(t) = time with Newton + bisection). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  const solve = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-6) return t
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    let lo = 0
    let hi = 1
    t = x
    for (let i = 0; i < 40 && hi - lo > 1e-7; i++) {
      if (sampleX(t) < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return t
  }
  return (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : sampleY(solve(x)))
}

/** A WaveKit easing name (`'emphasizedAccelerate'`) → its CSS value; CSS easings pass through.
 *  WAAPI and CSS only understand CSS easing strings — a bare token name throws in `animate()`. */
export function cssEasing(easing: string): string {
  return (easings as Record<string, string>)[easing] ?? easing
}

/** Parse `linear`, `cubic-bezier(…)`, CSS keywords or a WaveKit easing name into a JS function. */
export function parseEasing(easing: string): (t: number) => number {
  const named = (easings as Record<string, string>)[easing]
  const e = (named ?? easing).trim()
  const keywords: Record<string, [number, number, number, number]> = {
    ease: [0.25, 0.1, 0.25, 1],
    'ease-in': [0.42, 0, 1, 1],
    'ease-out': [0, 0, 0.58, 1],
    'ease-in-out': [0.42, 0, 0.58, 1],
  }
  if (e === 'linear') return (t) => t
  if (keywords[e]) return cubicBezier(...keywords[e]!)
  const m = /^cubic-bezier\(([^)]+)\)$/.exec(e)
  if (m) {
    const [a, b, c, d] = m[1]!.split(',').map(Number)
    if ([a, b, c, d].every((n) => Number.isFinite(n))) return cubicBezier(a!, b!, c!, d!)
  }
  return (t) => t
}
