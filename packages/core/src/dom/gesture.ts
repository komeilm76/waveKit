/**
 * Small, framework-agnostic gesture helpers shared by every drag-to-dismiss surface
 * (bottom sheet, snackbar, swipeable list items, drawers), so they all *feel* the same.
 */

/** Distance in px before a mouse press becomes a drag (prevents accidental drags on click). */
export const DRAG_START_THRESHOLD = 4

/**
 * Drag slop per pointer type: how far a press may wander and still be a tap. Fingers are
 * imprecise (Android's touch slop is 8 dp), so a 4 px touch slop turned wobbly taps into drags.
 */
export const DRAG_SLOP = { mouse: DRAG_START_THRESHOLD, pen: 6, touch: 8 } as const

/** The drag slop for a `PointerEvent.pointerType` (unknown types are treated like touch). */
export function dragSlop(pointerType: string): number {
  return DRAG_SLOP[pointerType as keyof typeof DRAG_SLOP] ?? DRAG_SLOP.touch
}

/** Defaults: dismiss when dragged past 30 % of the surface, or flicked faster than 0.6 px/ms. */
export const DISMISS_DISTANCE_RATIO = 0.3
export const DISMISS_VELOCITY = 0.6

export interface VelocityTracker {
  /** Record a position (px) at a timestamp (ms, e.g. `PointerEvent.timeStamp`). */
  add(position: number, time: number): void
  /**
   * Velocity in px/ms over the recent window (positive = increasing position). Pass the release
   * time (`PointerEvent.timeStamp` of pointerup): pointermove does not fire while the pointer rests,
   * so without it a flick followed by a pause would still read as a flick.
   */
  velocity(now?: number): number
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
    velocity(now) {
      if (samples.length < 2) return 0
      const end = now ?? samples[samples.length - 1]!.t
      const recent = samples.filter((s) => s.t >= end - windowMs && s.t <= end)
      if (recent.length < 2) return 0
      const first = recent[0]!
      const last = recent[recent.length - 1]!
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
  /**
   * A release moving back faster than this (px/ms) cancels a far drag. Slower reverse motion is
   * the finger settling as it lifts and must not cancel a drag the UI already showed as armed.
   * Default: half the flick velocity.
   */
  cancelVelocity?: number
}

/**
 * Should a drag of `distance` px on a surface `size` px long, released at `velocity` px/ms,
 * dismiss it? Distance and velocity must point the same way (a flick *back* never dismisses).
 */
export function shouldDismiss(distance: number, size: number, velocity: number, options: DismissDecisionOptions = {}): boolean {
  const ratio = options.distanceRatio ?? DISMISS_DISTANCE_RATIO
  const minV = options.velocity ?? DISMISS_VELOCITY
  const cancelV = options.cancelVelocity ?? minV / 2
  const dir = Math.sign(distance)
  if (dir === 0) return false
  const flungBack = Math.sign(velocity) === -dir && Math.abs(velocity) > cancelV
  if (Math.abs(distance) > size * ratio && !flungBack) return true
  return Math.sign(velocity) === dir && Math.abs(velocity) > minV && Math.abs(distance) > DRAG_START_THRESHOLD * 2
}

/** iOS-style resistance when dragging past a limit: grows with the square root of the overshoot. */
export function rubberBand(overshoot: number, factor = 2): number {
  return Math.sign(overshoot) * Math.sqrt(Math.abs(overshoot)) * factor
}

/** The fields of a `PointerEvent` a drag session needs (plain objects work in tests). */
export interface DragPoint {
  pointerId: number
  pointerType: string
  clientX: number
  clientY: number
  timeStamp: number
}

export interface DragSessionOptions {
  /** The axis the surface moves along. */
  axis: 'x' | 'y'
  /**
   * `lock` (default): the cross axis competes (the page scrolls that way), so the gesture is
   * abandoned when it moves more across than along. `free`: only movement along `axis` counts
   * (a grab handle with `touch-action: none`/`pinch-zoom`).
   */
  crossAxis?: 'lock' | 'free'
  /** Along-axis movement must exceed cross-axis movement × `bias` to claim the gesture. Default 1. */
  bias?: number
  /** Override the per-pointer-type slop. */
  slop?: number
}

export type DragMove =
  /** Still within the slop: could be a tap. */
  | { phase: 'pending' }
  /** The cross axis won (e.g. the page is scrolling); this session ignores the pointer from now on. */
  | { phase: 'rejected' }
  /** Dragging. `delta` is the along-axis offset, measured from where the slop ended, so the surface does not jump; `started` is true on the first dragging move (capture the pointer then). */
  | { phase: 'dragging'; delta: number; started: boolean }

export interface DragRelease {
  /** Along-axis offset at release (same origin as `DragMove.delta`). */
  delta: number
  /** Along-axis velocity at release, px/ms. */
  velocity: number
}

export interface DragSession {
  /** A pointer is down and owned by this session (pending or dragging). */
  readonly active: boolean
  /** The slop was crossed along the axis. */
  readonly dragging: boolean
  /** Begin tracking. Returns false (and changes nothing) when another pointer already owns the session, so a second finger cannot hijack the drag. */
  start(e: DragPoint): boolean
  /** Returns null for pointers this session does not own. */
  move(e: DragPoint): DragMove | null
  /** Ends the session. Returns the release only when a drag happened (null for taps and foreign pointers). */
  end(e: DragPoint): DragRelease | null
  /** pointercancel / lostpointercapture. Returns true when a drag was in progress (snap back, never commit). Pass the event to ignore foreign pointers. */
  cancel(e?: Pick<DragPoint, 'pointerId'>): boolean
}

/**
 * One drag gesture, done precisely and identically on every surface (swipeable list items,
 * snackbars, drawers, bottom sheets):
 *  - one pointer at a time (extra fingers are ignored, not swapped in);
 *  - a slop per pointer type before anything moves, then an axis decision (scroll vs drag);
 *  - the offset starts at 0 where the slop ended (no jump), then tracks the pointer 1:1;
 *  - release velocity measured at the release time (a flick followed by a pause is not a flick).
 */
export function createDragSession(options: DragSessionOptions): DragSession {
  const bias = options.bias ?? 1
  const free = options.crossAxis === 'free'
  const tracker = createVelocityTracker()
  let id: number | null = null
  let origin = { x: 0, y: 0 }
  let slop = 0
  let base = 0
  let state: 'idle' | 'pending' | 'dragging' | 'rejected' = 'idle'
  const along = (e: DragPoint) => (options.axis === 'x' ? e.clientX : e.clientY)
  const owns = (e: Pick<DragPoint, 'pointerId'>) => id !== null && e.pointerId === id
  const reset = () => {
    id = null
    state = 'idle'
  }
  return {
    get active() {
      return state === 'pending' || state === 'dragging'
    },
    get dragging() {
      return state === 'dragging'
    },
    start(e) {
      if (state === 'pending' || state === 'dragging') return false
      id = e.pointerId
      origin = { x: e.clientX, y: e.clientY }
      slop = options.slop ?? dragSlop(e.pointerType)
      state = 'pending'
      tracker.reset()
      tracker.add(along(e), e.timeStamp)
      return true
    },
    move(e) {
      if (!owns(e) || state === 'idle') return null
      if (state === 'rejected') return { phase: 'rejected' }
      const dMain = options.axis === 'x' ? e.clientX - origin.x : e.clientY - origin.y
      const dCross = options.axis === 'x' ? e.clientY - origin.y : e.clientX - origin.x
      tracker.add(along(e), e.timeStamp)
      let started = false
      if (state === 'pending') {
        const moved = free ? Math.abs(dMain) : Math.hypot(dMain, dCross)
        if (moved < slop) return { phase: 'pending' }
        if (!free && Math.abs(dMain) <= Math.abs(dCross) * bias) {
          state = 'rejected'
          return { phase: 'rejected' }
        }
        state = 'dragging'
        started = true
        // Start from where the slop ended, so the surface does not jump by the slop distance.
        base = Math.sign(dMain) * Math.min(slop, Math.abs(dMain))
      }
      return { phase: 'dragging', delta: dMain - base, started }
    },
    end(e) {
      if (!owns(e)) return null
      const wasDragging = state === 'dragging'
      const dMain = along(e) - (options.axis === 'x' ? origin.x : origin.y)
      tracker.add(along(e), e.timeStamp)
      const velocity = tracker.velocity(e.timeStamp)
      reset()
      return wasDragging ? { delta: dMain - base, velocity } : null
    },
    cancel(e) {
      if (e && !owns(e)) return false
      const wasDragging = state === 'dragging'
      reset()
      return wasDragging
    },
  }
}

/**
 * A completed horizontal flick between pages (tabs, calendar months), decided at release:
 * mostly horizontal (|dx| ≥ 1.5 |dy|) and either long enough (≥ 48 px within 600 ms) or a quick
 * flick (≥ 24 px at ≥ 0.5 px/ms on average). Returns -1 (moved left), 1 (moved right) or 0.
 */
export function swipeIntent(dx: number, dy: number, durationMs: number): -1 | 0 | 1 {
  const ax = Math.abs(dx)
  if (ax < Math.abs(dy) * 1.5) return 0
  const long = ax >= 48 && durationMs <= 600
  const flick = ax >= 24 && durationMs > 0 && ax / durationMs >= 0.5
  return long || flick ? (Math.sign(dx) as -1 | 1) : 0
}

/**
 * Swallow the click that a browser may dispatch right after a drag ends on `surface` (mouse and
 * pen do; a finger that moved past the tap slop does not). Without it, releasing a drag over a
 * link or button inside the surface activates it. The guard is scoped to the surface and lasts
 * until the end of the current task or the next press, so no later real click is ever eaten.
 */
export function suppressNextClick(surface: EventTarget | null | undefined): void {
  if (!surface) return
  const stop = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
    off()
  }
  const off = () => {
    surface.removeEventListener('click', stop, true)
    surface.removeEventListener('pointerdown', off, true)
  }
  surface.addEventListener('click', stop, true)
  surface.addEventListener('pointerdown', off, true)
  setTimeout(off, 0)
}
