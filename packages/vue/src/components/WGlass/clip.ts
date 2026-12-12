/**
 * Shapes cut out of a glass surface without touching its maps (WMenu's morph, WFabMenu's drops). The
 * surface keeps its laid-out size, so its refraction and rim maps stay valid; the visible shape is
 * the lens's inset and corners, and the refraction layer is shifted back by as much (`--_clip-*`,
 * read by glass.css), so it stays put and its filter keeps its geometry.
 */
/** The lens's insets, as glass.css reads them to shift the refraction layer back. */
export const CLIP_VARS = ['--_clip-t', '--_clip-r', '--_clip-b', '--_clip-l'] as const

/**
 * Clip the glass to `sides` (px in from the top, right, bottom and left) with corners `rad` (px, or
 * a border-radius value), or unclip. The lit rim, painted for the whole card, shows only as much
 * as `landed` (0 … 1): while the shape moves, the rim layer's hairlines are its edge.
 */
export function clipGlass(glass: HTMLElement, sides: [number, number, number, number] | null, rad: number | string = 0, landed = 1) {
  const lens = glass.querySelector<HTMLElement>(':scope > .wk-glass__lens')
  const backdrop = lens?.querySelector<HTMLElement>(':scope > .wk-glass__backdrop')
  const inner = glass.querySelector<HTMLElement>(':scope > .wk-glass__content')
  const lit = glass.querySelector<HTMLElement>(':scope > .wk-glass__rim')
  const round = typeof rad === 'string' ? rad : `${Math.max(0, rad)}px`
  if (lit) {
    // A filter, not opacity: WGlass owns the span's opacity (the rim's strength). A leaf: no backdrop root.
    lit.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
    lit.style.filter = sides && landed < 1 ? `opacity(${Math.round(landed * 1000) / 1000})` : ''
  }
  if (lens && backdrop) {
    // Adhering glass: the lens takes the shape (its rounded overflow clip), and the refraction layer
    // is shifted back by as much, so it stays where it was and its filter keeps its geometry. A
    // clip-path on the layer would not do: Chromium clips a backdrop filter's output to the clip's
    // bounding box only, which shows the full panel's lit rim in the square corners.
    // The layer is placed by its CSS from these variables (and its reach, set by WGlass): one
    // write per frame, which no re-render of WGlass can undo for a frame.
    glass.style.clipPath = ''
    CLIP_VARS.forEach((name, i) => (sides ? lens.style.setProperty(name, `${sides[i]}px`) : lens.style.removeProperty(name)))
    lens.style.inset = sides ? sides.map((v) => `${v}px`).join(' ') : ''
    lens.style.borderRadius = sides ? round : ''
    if (inner) inner.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
  } else {
    glass.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
    if (inner) inner.style.clipPath = ''
  }
}
