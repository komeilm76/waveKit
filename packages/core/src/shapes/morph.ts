/**
 * M3 Expressive shape library (the subset the loading indicator and expressive avatars use) as
 * **polar radius samples**: every shape is `n` radii at evenly spaced angles, normalised so the
 * largest radius is 1. Two shapes with the same `n` morph point-for-point by interpolating radii,
 * so any shape can morph into any other without path-matching tricks.
 *
 * All shapes here are star-shaped around their centre (each ray from the centre crosses the
 * outline once), which is what makes the polar representation exact.
 *
 * Pure and framework-free: Vue, React and Angular share the geometry, and it is unit-testable
 * without a DOM.
 */

export type MaterialShape = 'circle' | 'softBurst' | 'cookie9' | 'pentagon' | 'pill' | 'sunny' | 'cookie4' | 'oval' | 'square' | 'clover' | 'flower'

/** The M3 loading indicator's indeterminate sequence. */
export const LOADING_SHAPES: readonly MaterialShape[] = ['softBurst', 'cookie9', 'pentagon', 'pill', 'sunny', 'cookie4', 'oval']

const TAU = Math.PI * 2
const round = (n: number) => Math.round(n * 100) / 100

/** Rounded regular polygon: polygon radius blended toward its circumcircle by `rounding` (0–1). */
function roundedPolygon(sides: number, rounding: number, rotation = 0) {
  const sector = TAU / sides
  return (t: number) => {
    const a = (((t - rotation) % sector) + sector) % sector
    const poly = Math.cos(Math.PI / sides) / Math.cos(a - sector / 2)
    // Rounding = soft-min of the polygon and a slightly smaller circle (no sharp vertices).
    const k = 1 - rounding * 0.18
    const p = 6
    return (poly ** -p + k ** -p) ** (-1 / p)
  }
}

/** Ray–capsule intersection: a capsule of half-length `c` and radius `b` along the x axis, rotated. */
function capsule(c: number, b: number, rotation: number) {
  return (t: number) => {
    const dx = Math.cos(t - rotation)
    const dy = Math.sin(t - rotation)
    const side = Math.abs(dy) > 1e-9 ? b / Math.abs(dy) : Infinity
    if (Math.abs(side * dx) <= c) return side
    const cx = Math.sign(dx) * c
    const dot = dx * cx
    return dot + Math.sqrt(dot * dot - cx * cx + b * b)
  }
}

/** Scalloped outline: `lobes` bumps, `depth` = how far the valleys dip (fraction of the radius). */
const scallop = (lobes: number, depth: number, sharpness = 1, rotation = 0) => (t: number) =>
  1 - depth * ((1 - Math.cos(lobes * (t - rotation))) / 2) ** sharpness

const generators: Record<MaterialShape, (t: number) => number> = {
  circle: () => 1,
  // 10 soft points with narrow valleys.
  softBurst: scallop(10, 0.2, 0.75, -Math.PI / 2),
  cookie9: scallop(9, 0.11, 1.6, -Math.PI / 2),
  pentagon: roundedPolygon(5, 1, -Math.PI / 2),
  pill: capsule(0.42, 0.58, -Math.PI / 4),
  sunny: scallop(8, 0.14, 0.9, -Math.PI / 2),
  cookie4: scallop(4, 0.22, 1.8, Math.PI / 4),
  oval: (t: number) => {
    const a = 1
    const b = 0.68
    const phi = t + Math.PI / 4
    return (a * b) / Math.sqrt((b * Math.cos(phi)) ** 2 + (a * Math.sin(phi)) ** 2)
  },
  square: roundedPolygon(4, 1, Math.PI / 4),
  clover: scallop(4, 0.38, 2.2, Math.PI / 4),
  flower: scallop(8, 0.28, 1.4, -Math.PI / 2),
}

const cache = new Map<string, Float64Array>()

/**
 * `n` radii (angles `i / n · 2π`, starting at 3 o'clock, clockwise in screen space), normalised
 * to a maximum of 1. Results are cached; treat the returned array as read-only.
 */
export function shapeRadii(shape: MaterialShape, n = 96): Float64Array {
  const key = `${shape}:${n}`
  const hit = cache.get(key)
  if (hit) return hit
  const f = generators[shape]
  const out = new Float64Array(n)
  let max = 0
  for (let i = 0; i < n; i++) {
    out[i] = f((i / n) * TAU)
    if (out[i]! > max) max = out[i]!
  }
  for (let i = 0; i < n; i++) out[i]! /= max
  cache.set(key, out)
  return out
}

/** Interpolates two radius arrays of equal length (`t` may overshoot 0–1, for springy morphs). */
export function morphRadii(a: Float64Array, b: Float64Array, t: number): Float64Array {
  const out = new Float64Array(a.length)
  for (let i = 0; i < a.length; i++) out[i] = Math.max(0, a[i]! + (b[i]! - a[i]!) * t)
  return out
}

/** Closed SVG path for radii centred at (`cx`, `cy`), scaled to `radius`, rotated by `rotationDeg`. */
export function radiiToPath(radii: Float64Array, cx: number, cy: number, radius: number, rotationDeg = 0): string {
  const n = radii.length
  const rot = (rotationDeg * Math.PI) / 180
  let d = ''
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU + rot
    const r = radii[i]! * radius
    d += `${i === 0 ? 'M' : 'L'}${round(cx + r * Math.cos(t))} ${round(cy + r * Math.sin(t))}`
  }
  return `${d}Z`
}

/** `clip-path: polygon(…)` in percentages (responsive; for avatars and image masks). */
export function radiiToPolygon(radii: Float64Array): string {
  const n = radii.length
  const pts: string[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU
    pts.push(`${round(50 + 50 * radii[i]! * Math.cos(t))}% ${round(50 + 50 * radii[i]! * Math.sin(t))}%`)
  }
  return `polygon(${pts.join(', ')})`
}

/** Convenience: the static path of one shape. */
export function shapePath(shape: MaterialShape, size: number, n = 96): string {
  return radiiToPath(shapeRadii(shape, n), size / 2, size / 2, size / 2)
}

/**
 * Underdamped spring progress 0 → 1 (slight overshoot), the feel of M3's shape morphs.
 * `t` in ms; settles in about `duration` ms.
 */
export function morphSpring(t: number, duration = 650, damping = 0.6): number {
  if (t <= 0) return 0
  // e^(−ζωt) ≈ 1 % at t = duration ⇒ ζω·duration ≈ 4.6; ω = 8 / duration (rad/ms) with ζ = 0.6.
  const omega = 8 / duration
  const wd = omega * Math.sqrt(1 - damping * damping)
  const e = Math.exp(-damping * omega * t)
  return 1 - e * (Math.cos(wd * t) + ((damping * omega) / wd) * Math.sin(wd * t))
}

export interface LoadingFrame {
  radii: Float64Array
  rotation: number
}

/**
 * Indeterminate loading indicator frame at time `t` (ms): morphs through `LOADING_SHAPES`
 * (`period` ms per shape, spring-eased) while rotating — a slow continuous turn plus 90° per morph.
 */
export function loadingFrame(t: number, n = 96, period = 650): LoadingFrame {
  const shapes = LOADING_SHAPES
  const step = Math.floor(t / period)
  const local = t - step * period
  const from = shapeRadii(shapes[step % shapes.length]!, n)
  const to = shapeRadii(shapes[(step + 1) % shapes.length]!, n)
  const p = morphSpring(local, period)
  return { radii: morphRadii(from, to, p), rotation: ((t / 4666) * 360 + (step + p) * 90) % 360 }
}

/** Determinate frame: circle → soft burst as progress goes 0 → 1, turning half a revolution. */
export function determinateLoadingFrame(progress: number, n = 96): LoadingFrame {
  const p = Math.min(1, Math.max(0, progress))
  return { radii: morphRadii(shapeRadii('circle', n), shapeRadii('softBurst', n), p), rotation: p * 180 }
}
