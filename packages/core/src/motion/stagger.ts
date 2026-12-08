/**
 * Stagger — distribute start delays across many elements (lists, grids, characters).
 * The Anime.js model: start from the first, last, centre or any index; in a grid the delay
 * follows the *distance* from the origin cell, so reveals ripple outward like a wave.
 */
export interface StaggerOptions {
  /** ms between neighbours (default 40). */
  each?: number
  /** Origin: index, or `first` | `last` | `center` (default `first`). */
  from?: number | 'first' | 'last' | 'center'
  /** `[columns, rows]` — compute distance in 2D. */
  grid?: [number, number]
  /** Restrict grid distance to one axis. */
  axis?: 'x' | 'y'
  /** Easing applied over the normalised distance (e.g. slow start, quick finish). */
  ease?: (t: number) => number
  /** ms added to every delay. */
  start?: number
  /** Upper bound for the *total* spread in ms (long lists must not take seconds). Default 600. */
  maxTotal?: number
}

export function staggerDelays(count: number, options: StaggerOptions = {}): number[] {
  if (count <= 0) return []
  const { each = 40, from = 'first', grid, axis, ease, start = 0, maxTotal = 600 } = options
  const origin = from === 'first' ? 0 : from === 'last' ? count - 1 : from === 'center' ? (count - 1) / 2 : from
  const distances: number[] = []
  for (let i = 0; i < count; i++) {
    if (grid) {
      const [cols] = grid
      const ox = from === 'center' ? (cols - 1) / 2 : Math.round(origin) % cols
      const oy = from === 'center' ? (Math.ceil(count / cols) - 1) / 2 : Math.floor(Math.round(origin) / cols)
      const dx = (i % cols) - ox
      const dy = Math.floor(i / cols) - oy
      distances.push(axis === 'x' ? Math.abs(dx) : axis === 'y' ? Math.abs(dy) : Math.hypot(dx, dy))
    } else distances.push(Math.abs(i - origin))
  }
  const max = Math.max(...distances, 0)
  const stepEach = max * each > maxTotal && max > 0 ? maxTotal / max : each
  return distances.map((d) => {
    const n = max ? d / max : 0
    const eased = ease ? ease(n) * max : d
    return Math.round(start + eased * stepEach)
  })
}
