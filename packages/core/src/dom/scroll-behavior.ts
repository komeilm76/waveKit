/**
 * Scroll-linked bar behaviour (top app bar, bottom navigation bar), as a pure reducer.
 *
 *  - **Hide on scroll**: hides after the user has scrolled *down* by `threshold` px in one
 *    direction and reveals after `threshold` px *up* — direction changes reset the
 *    accumulator, so tiny jitters (trackpad inertia, iOS rubber-banding) never flicker it.
 *    Always visible inside `topZone` (near the top of the page).
 *  - **Elevate**: true once content has scrolled under the bar.
 *  - **Collapse progress**: 0 → 1 over `collapseRange` px (medium/large app bars shrinking
 *    their headline into the small bar).
 */
export interface BarScrollState {
  y: number
  hidden: boolean
  elevated: boolean
  progress: number
  /** Distance travelled in the current direction (signed). */
  acc: number
}

export interface BarScrollOptions {
  threshold?: number
  topZone?: number
  collapseRange?: number
}

export function initialBarScrollState(y = 0): BarScrollState {
  return { y, hidden: false, elevated: y > 0, progress: 0, acc: 0 }
}

export function nextBarScrollState(prev: BarScrollState, y: number, options: BarScrollOptions = {}): BarScrollState {
  const threshold = options.threshold ?? 24
  const topZone = options.topZone ?? 64
  const range = options.collapseRange ?? 0
  const yy = Math.max(0, y) // ignore overscroll bounce
  const delta = yy - prev.y
  const acc = delta === 0 ? prev.acc : Math.sign(delta) === Math.sign(prev.acc) ? prev.acc + delta : delta
  let hidden = prev.hidden
  if (yy <= topZone) hidden = false
  else if (acc > threshold) hidden = true
  else if (acc < -threshold) hidden = false
  return {
    y: yy,
    acc,
    hidden,
    elevated: yy > 0,
    progress: range > 0 ? Math.min(1, yy / range) : 0,
  }
}
