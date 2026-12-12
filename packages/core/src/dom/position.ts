/**
 * Anchored positioning for floating surfaces (menus, selects, popovers, tooltips).
 *
 * `computePosition` is a *pure* function (rects in, coordinates out), so it is exhaustively
 * unit-testable and identical across frameworks. It implements the three behaviours that
 * matter for real devices:
 *
 *  - flip:   if the preferred side does not fit, use the opposite side (if that fits better)
 *  - shift:  slide along the cross axis to stay inside the viewport (minus `padding`)
 *  - size:   report the space available on the chosen side as `maxHeight` / `maxWidth`, so long
 *            lists scroll inside the surface instead of running off a phone screen
 *
 * It also returns `origin` — the CSS transform-origin pointing back at the anchor, so the
 * surface visibly grows *out of* the control that opened it.
 */
export type Side = 'top' | 'bottom' | 'left' | 'right'
export type Align = 'start' | 'center' | 'end'
export type Placement = Side | `${Side}-start` | `${Side}-end`

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface PositionOptions {
  placement?: Placement
  /** Gap between anchor and surface in px. */
  offset?: number
  /** Minimum distance from viewport edges in px. */
  padding?: number
  flip?: boolean
  shift?: boolean
  /** Make the surface at least as wide as the anchor (selects, comboboxes). */
  matchWidth?: boolean
  /**
   * Lay the surface **over** the anchor instead of beside it (`offset` is ignored): its edge on the
   * placement side lines up with the anchor's far edge, so `bottom-start` puts the surface's top-start
   * corner on the anchor's top-start corner and it extends downwards; flipped to `top`, its bottom
   * lines up with the anchor's bottom. iOS 26 menus open like this, morphing out of their button.
   * `origin` then points at the anchor's centre.
   */
  cover?: boolean
}

export interface PositionResult {
  x: number
  y: number
  placement: Placement
  side: Side
  align: Align
  /** Space available along the main axis on the chosen side. */
  maxHeight: number
  maxWidth: number
  /** Effective width when `matchWidth` is set, otherwise the floating width. */
  width: number
  /** CSS transform-origin (relative to the surface) pointing at the anchor. */
  origin: string
}

const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

export function parsePlacement(p: Placement): { side: Side; align: Align } {
  const [side, align] = p.split('-') as [Side, Align | undefined]
  return { side, align: align ?? 'center' }
}

function space(side: Side, anchor: Rect, viewport: Rect, offset: number, padding: number): number {
  switch (side) {
    case 'top':
      return anchor.y - viewport.y - offset - padding
    case 'bottom':
      return viewport.y + viewport.height - (anchor.y + anchor.height) - offset - padding
    case 'left':
      return anchor.x - viewport.x - offset - padding
    case 'right':
      return viewport.x + viewport.width - (anchor.x + anchor.width) - offset - padding
  }
}

/**
 * An element's box without its transforms, centred where it is drawn. A scale on an anchor is visual
 * feedback (a button's press), so a surface placed against it — or a morph starting from it — must
 * not shift by the pixel or two the press takes off. Scales keep the centre; a translate moves it
 * and is followed. Elements without layout sizes (SVG) fall back to the drawn rect.
 */
export function layoutRect(el: Element): Rect {
  const r = el.getBoundingClientRect()
  const h = el as HTMLElement
  const w = h.offsetWidth || r.width
  const ht = h.offsetHeight || r.height
  return { x: r.left + (r.width - w) / 2, y: r.top + (r.height - ht) / 2, width: w, height: ht }
}

function clamp(v: number, min: number, max: number): number {
  return max < min ? min : Math.min(Math.max(v, min), max)
}

export function computePosition(anchor: Rect, floating: { width: number; height: number }, viewport: Rect, options: PositionOptions = {}): PositionResult {
  const { placement = 'bottom', padding = 8, flip = true, shift = true, matchWidth = false, cover = false } = options
  const parsed = parsePlacement(placement)
  let { side } = parsed
  const { align } = parsed
  // Covering = a negative gap of the anchor's whole depth along the main axis.
  const offset = cover ? -(side === 'top' || side === 'bottom' ? anchor.height : anchor.width) : (options.offset ?? 8)
  const width = matchWidth ? Math.max(floating.width, anchor.width) : floating.width
  const height = floating.height
  const vertical = (s: Side) => s === 'top' || s === 'bottom'
  const need = (s: Side) => (vertical(s) ? height : width)

  if (flip) {
    const here = space(side, anchor, viewport, offset, padding)
    const there = space(opposite[side], anchor, viewport, offset, padding)
    if (here < need(side) && there > here) side = opposite[side]
  }

  let x: number
  let y: number
  if (vertical(side)) {
    y = side === 'bottom' ? anchor.y + anchor.height + offset : anchor.y - offset - height
    x = align === 'start' ? anchor.x : align === 'end' ? anchor.x + anchor.width - width : anchor.x + anchor.width / 2 - width / 2
    if (shift) x = clamp(x, viewport.x + padding, viewport.x + viewport.width - padding - width)
  } else {
    x = side === 'right' ? anchor.x + anchor.width + offset : anchor.x - offset - width
    y = align === 'start' ? anchor.y : align === 'end' ? anchor.y + anchor.height - height : anchor.y + anchor.height / 2 - height / 2
    if (shift) y = clamp(y, viewport.y + padding, viewport.y + viewport.height - padding - height)
  }

  const mainSpace = Math.max(0, space(side, anchor, viewport, offset, padding))
  const maxHeight = vertical(side) ? mainSpace : viewport.height - padding * 2
  const maxWidth = vertical(side) ? viewport.width - padding * 2 : mainSpace

  // If the surface is taller than the space (after flipping), pin it to the viewport edge so
  // it stays fully visible; callers apply maxHeight and the content scrolls.
  if (side === 'top' && y < viewport.y + padding) y = viewport.y + padding
  if (side === 'bottom' && y + Math.min(height, maxHeight) > viewport.y + viewport.height - padding) {
    y = Math.max(viewport.y + padding, viewport.y + viewport.height - padding - Math.min(height, maxHeight))
  }

  // transform-origin: the anchor's centre projected onto the surface edge that faces it.
  const ax = clamp(anchor.x + anchor.width / 2 - x, 0, width)
  const ay = clamp(anchor.y + anchor.height / 2 - y, 0, height)
  const origin = cover
    ? `${round(ax)}px ${round(Math.min(ay, maxHeight))}px`
    : vertical(side) ? `${round(ax)}px ${side === 'bottom' ? 0 : round(Math.min(height, maxHeight))}px` : `${side === 'right' ? 0 : round(width)}px ${round(ay)}px`

  const finalPlacement = (align === 'center' ? side : `${side}-${align}`) as Placement
  return { x: round(x), y: round(y), placement: finalPlacement, side, align, maxHeight: round(maxHeight), maxWidth: round(maxWidth), width: round(width), origin }
}

function round(v: number): number {
  return Math.round(v * 100) / 100
}

/** Viewport rect, preferring the *visual* viewport (accounts for the mobile keyboard & pinch-zoom). */
export function getViewportRect(): Rect {
  if (typeof window === 'undefined') return { x: 0, y: 0, width: 0, height: 0 }
  const vv = window.visualViewport
  if (vv) return { x: vv.offsetLeft, y: vv.offsetTop, width: vv.width, height: vv.height }
  return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }
}

/**
 * Re-run `update` whenever the anchor could have moved: scroll (any ancestor), resize, visual
 * viewport changes (mobile keyboard), and size changes of anchor or surface. Batched to one
 * call per animation frame. Returns a cleanup function.
 */
export function autoUpdate(anchor: Element, floating: Element, update: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  let frame = 0
  const schedule = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      update()
    })
  }
  window.addEventListener('scroll', schedule, { capture: true, passive: true })
  window.addEventListener('resize', schedule, { passive: true })
  window.visualViewport?.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('scroll', schedule)
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
  ro?.observe(anchor)
  ro?.observe(floating)
  update()
  return () => {
    if (frame) cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule, { capture: true })
    window.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('scroll', schedule)
    ro?.disconnect()
  }
}
