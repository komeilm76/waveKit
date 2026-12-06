/**
 * Small, framework-agnostic gesture helpers shared by every drag-to-dismiss surface
 * (bottom sheet, snackbar, swipeable list items, drawers), so they all *feel* the same.
 */

/** Distance in px before a press becomes a drag (prevents accidental drags on tap). */
export const DRAG_START_THRESHOLD = 4

/** Defaults: dismiss when dragged past 30 % of the surface, or flicked faster than 0.6 px/ms. */
export const DISMISS_DISTANCE_RATIO = 0.3
export const DISMISS_VELOCITY = 0.6

export interface VelocityTracker {
  /** Record a position (px) at a timestamp (ms, e.g. `PointerEvent.timeStamp`). */
  add(position: number, time: number): void
  /** Velocity in px/ms over the recent window (positive = increasing position). */
  velocity(): number
  reset(): void
}

/**
 * Tracks pointer velocity using only the last `windowMs` of samples. Using the whole drag
 * would make a slow drag that ends in a flick look slow, and a flick that stopped before
 * release look fast — both feel wrong.
 */
export function createVelocityTracker(windowMs = 100): VelocityTracker {
  let samples: Array<{ p: number; t: number }> = []
  return {
    add(p, t) {
      samples.push({ p, t })
      const cutoff = t - windowMs
      while (samples.length > 2 && samples[0]!.t < cutoff) samples.shift()
    },
    velocity() {
      if (samples.length < 2) return 0
      const first = samples[0]!
      const last = samples[samples.length - 1]!
      const dt = last.t - first.t
      return dt > 0 ? (last.p - first.p) / dt : 0
    },
    reset() {
      samples = []
    },
  }
}

export interface DismissDecisionOptions {
  distanceRatio?: number
  velocity?: number
}

/**
 * Should a drag of `distance` px on a surface `size` px long, released at `velocity` px/ms,
 * dismiss it? Distance and velocity must point the same way (a flick *back* never dismisses).
 */
export function shouldDismiss(distance: number, size: number, velocity: number, options: DismissDecisionOptions = {}): boolean {
  const ratio = options.distanceRatio ?? DISMISS_DISTANCE_RATIO
  const minV = options.velocity ?? DISMISS_VELOCITY
  const dir = Math.sign(distance)
  if (dir === 0) return false
  if (Math.abs(distance) > size * ratio && Math.sign(velocity) !== -dir) return true
  return Math.sign(velocity) === dir && Math.abs(velocity) > minV && Math.abs(distance) > DRAG_START_THRESHOLD * 2
}

/** iOS-style resistance when dragging past a limit: grows with the square root of the overshoot. */
export function rubberBand(overshoot: number, factor = 2): number {
  return Math.sign(overshoot) * Math.sqrt(Math.abs(overshoot)) * factor
}
