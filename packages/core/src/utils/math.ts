/** Clamp `value` into the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Linear interpolation between `a` and `b` by `t` (0 → a, 1 → b). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Re-map `value` from range [inMin, inMax] into [outMin, outMax] (unclamped). */
export function mapRange(value: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  if (inMax === inMin) return outMin
  return outMin + ((value - inMin) * (outMax - outMin)) / (inMax - inMin)
}

/** Ken Perlin's smootherstep: C2-continuous S-curve on [0, 1]. */
export function smootherstep(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

/** Round to a fixed number of decimals without floating noise (e.g. 0.30000000000000004). */
export function round(value: number, decimals = 3): number {
  const f = 10 ** decimals
  return Math.round(value * f) / f
}
