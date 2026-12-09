/**
 * Slider maths shared by every adapter's single- and multi-thumb sliders (WAI-ARIA slider and
 * multi-thumb slider patterns). Pure functions: no DOM access besides the numbers passed in.
 */
import { clamp } from '../utils/math.ts'

export interface SliderBounds {
  min: number
  max: number
  step: number
}

/** Number of decimals in `step`, so `0.1 + 0.2` snaps to `0.3`, not `0.30000000000000004`. */
function decimalsOf(step: number): number {
  const s = String(step)
  if (s.includes('e-')) return Number(s.split('e-')[1])
  return (s.split('.')[1] ?? '').length
}

/** Snaps `value` to the nearest step counted from `min`, clamped into [min, max]. */
export function snapToStep(value: number, { min, max, step }: SliderBounds): number {
  if (!(step > 0) || !Number.isFinite(value)) return clamp(Number.isFinite(value) ? value : min, min, max)
  const stepped = Math.round((value - min) / step) * step + min
  return clamp(Number(stepped.toFixed(decimalsOf(step))), min, max)
}

/** Position of a pointer along a horizontal track as a 0…1 ratio from the inline start. */
export function trackRatio(clientX: number, rect: { left: number; width: number }, rtl = false): number {
  const ratio = rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0
  return rtl ? 1 - ratio : ratio
}

/**
 * Where a press landed relative to the thumb's centre, when it landed on the thumb (within
 * `radius` px, normally half the touch target); 0 for a press on the bare track. Subtract it
 * from every pointer position of the drag: grabbing a thumb off-centre must not move the value
 * (the M3 handle is 4 px wide inside a 48 px target, so the jump could be 10 % of the track).
 */
export function grabOffset(clientX: number, thumbCenterX: number, radius = 24): number {
  const d = clientX - thumbCenterX
  return Math.abs(d) <= radius ? d : 0
}

/**
 * The value a key press moves to, or `null` when the key is not a slider key.
 * Arrows ±step (Left/Right flipped in RTL), PageUp/PageDown ±max(step, 10 % of the range),
 * Home/End jump to the (thumb's) min/max.
 */
export function sliderKeyTarget(key: string, current: number, { min, max, step }: SliderBounds, rtl = false): number | null {
  const big = Math.max(step, (max - min) / 10)
  switch (key) {
    case 'ArrowUp':
      return current + step
    case 'ArrowDown':
      return current - step
    case 'ArrowRight':
      return current + (rtl ? -step : step)
    case 'ArrowLeft':
      return current + (rtl ? step : -step)
    case 'PageUp':
      return current + big
    case 'PageDown':
      return current - big
    case 'Home':
      return min
    case 'End':
      return max
    default:
      return null
  }
}

export type RangeValue = [number, number]

/** Sorted, snapped and clamped copy of a range value; tolerates reversed or out-of-range input. */
export function normalizeRange(value: readonly number[] | null | undefined, bounds: SliderBounds): RangeValue {
  const a = snapToStep(value?.[0] ?? bounds.min, bounds)
  const b = snapToStep(value?.[1] ?? bounds.max, bounds)
  return a <= b ? [a, b] : [b, a]
}

/**
 * Which thumb a press at `target` grabs: the closer one. When both thumbs sit on the same spot,
 * pressing above takes the upper thumb and below (or exactly on it) the lower one, so a collapsed
 * range can always be pulled apart in either direction.
 */
export function closestThumb(target: number, [lo, hi]: RangeValue): 0 | 1 {
  if (lo === hi) return target > hi ? 1 : 0
  return Math.abs(target - lo) <= Math.abs(target - hi) ? 0 : 1
}

/**
 * Moves one thumb to `target` (snapped) without letting the thumbs cross: the lower thumb
 * stops `minDistance` below the upper one and vice versa.
 */
export function moveRangeThumb(range: RangeValue, thumb: 0 | 1, target: number, bounds: SliderBounds, minDistance = 0): RangeValue {
  const [lo, hi] = range
  const gap = Math.max(0, minDistance)
  const next = snapToStep(target, bounds)
  if (thumb === 0) return [Math.max(bounds.min, Math.min(next, hi - gap)), hi]
  return [lo, Math.min(bounds.max, Math.max(next, lo + gap))]
}

/** The [min, max] a thumb can currently reach (for its `aria-valuemin` / `aria-valuemax`). */
export function thumbBounds([lo, hi]: RangeValue, thumb: 0 | 1, { min, max }: SliderBounds, minDistance = 0): [number, number] {
  const gap = Math.max(0, minDistance)
  return thumb === 0 ? [min, Math.max(min, hi - gap)] : [Math.min(max, lo + gap), max]
}
