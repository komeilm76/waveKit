/**
 * Glass bubble sizes: how large a control's glass bubble is against the track it moves on.
 *
 * - `inset`: inside the track, clear of its edges.
 * - `onset`: as thick as the track, its edges on the track's edges.
 * - `outset`: past the track's edges (the swollen bubble that overhangs it).
 *
 * WSwitch (`glassBubble`) lays its bubble out in switch.css; these helpers mirror that geometry so
 * the bubble's refraction (bezel, depth) scales with the size it is actually drawn at.
 */
export type GlassBubbleSize = 'inset' | 'onset' | 'outset'

/** The inset switch bubble's gap to the track's edges (px), as switch.css: `max(2px, track × 0.0625)`. */
export function switchBubbleGap(track: number): number {
  return Math.max(2, track * 0.0625)
}

/**
 * A switch bubble's thickness across the track (px), as switch.css lays it out: the track less a gap
 * on each side (`inset`), the track (`onset`), or 1.125 × the knob (`outset`).
 */
export function switchBubbleThickness(size: GlassBubbleSize, knob: number, track: number): number {
  if (size === 'inset') return track - 2 * switchBubbleGap(track)
  if (size === 'onset') return track
  return knob * 1.125
}

/**
 * A switch bubble's bezel and depth (px), scaled from its thickness. The outset bubble on a knob of
 * `k` px keeps its tuned values (bezel `k × 0.44`, depth `k × 0.375`); the smaller sizes scale them
 * down in proportion, so a thinner bubble keeps the same profile.
 */
export function switchBubbleOptics(size: GlassBubbleSize, knob: number, track: number): { bezel: number; thickness: number } {
  const k = switchBubbleThickness(size, knob, track) / 1.125
  return { bezel: Math.round(k * 0.44), thickness: Math.round(k * 0.375) }
}

/**
 * The lens's drawn scale along its travel while it moves: the lift's growth times the speed's
 * stretch, capped at what the element is laid out at. The glass is laid out at its lifted size
 * (`2 × max(0, growBy)` larger than the tab) and must never be drawn larger than that — upscaling
 * a backdrop-filtered element blurs its rim into a halo and smears its refraction map, which read
 * as a glitch exactly while the bubble moved fast (measured: a 1.069 × draw on a flick). So the
 * stretch shares the growth's layout budget along the bar instead of adding to it: at full lift the
 * whole budget is spent, and a fast bubble keeps the layout size, squashed by its cross-axis
 * narrowing rather than swollen past it. `growth` is the lift spring (0…1), `stretch` the speed's
 * squash (0…0.2). Across the bar the stretch only narrows, so that axis never upscales.
 */
export function lensDragScale(lensWidth: number, growBy: number, growth: number, stretch: number): number {
  const natural = (1 + (growth * growBy * 2) / lensWidth) * (1 + stretch)
  return Math.min(natural, (lensWidth + Math.max(0, growBy) * 2) / lensWidth)
}
