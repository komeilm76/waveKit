/**
 * Interactive glass: the light and the give of a glass surface under the pointer (iOS 26's
 * interactive glass, which "responds to touch by scaling, bouncing and shimmering"). Framework-
 * neutral: an adapter passes the surface's pointer events to the handlers, and the styles read what
 * they write on the element.
 *
 * - **Hover** (mouse and pen only, so a tap never leaves a light behind): `data-glass-hover`, and the
 *   pointer position as `--_gx` / `--_gy` (px in the element's box), for a soft light that follows it.
 * - **Press** (any pointer, primary button): `data-glass-press`, the press point in `--_gx` / `--_gy`
 *   (the bloom spreads from there) and `--_swell`, the scale that grows the surface by `swell` px
 *   across its width. The give is the same few pixels whatever the size: a wide field scales by less
 *   than a small control, as a large pane of glass deforms less under the same finger. A press that
 *   lands on `skip` (a field's own buttons) lights up but does not swell the surface.
 * - The press ends on release or cancel anywhere (window listeners: the pointer may leave the
 *   surface), when the surface is disabled, or on `destroy()`. The position stays, so the light
 *   fades where it was.
 */

/** The parts of a pointer event the handlers read (DOM events and React's synthetic events both fit). */
export interface GlassPointerEvent {
  currentTarget: EventTarget | null
  target: EventTarget | null
  clientX: number
  clientY: number
  pointerType: string
  button: number
}

export interface GlassTouchOptions {
  /** How many px the surface grows across its width while pressed (default 6). */
  swell?: number
  /** Presses inside an element matching this selector light up without swelling. */
  skip?: string
  /** Whether the surface reacts now (glass on, not disabled or read-only). Checked on every event. */
  enabled?: () => boolean
}

export interface GlassTouch {
  pointerenter(e: GlassPointerEvent): void
  pointermove(e: GlassPointerEvent): void
  pointerleave(e: GlassPointerEvent): void
  pointerdown(e: GlassPointerEvent): void
  /** Ends a press in progress and removes the window listeners. */
  destroy(): void
}

/** The largest swell, for very small surfaces (a 40 px control grows by 6 px at most 15 %). */
export const GLASS_SWELL_MAX = 1.08

/** The scale that grows a surface `width` px wide by `px` px (1 when it has no width yet). */
export function glassSwell(width: number, px: number): number {
  if (!(width > 0) || !(px > 0)) return 1
  return Math.round(Math.min(GLASS_SWELL_MAX, 1 + px / width) * 10000) / 10000
}

export function createGlassTouch(options: GlassTouchOptions = {}): GlassTouch {
  const swellPx = options.swell ?? 6
  const enabled = options.enabled ?? (() => true)
  let pressed: HTMLElement | null = null
  let frame = 0
  let pending: { el: HTMLElement; x: number; y: number } | null = null

  function place(el: HTMLElement, x: number, y: number): DOMRect {
    const r = el.getBoundingClientRect()
    // The element may be scaled (pressed): divide by the rendered/layout ratio to stay in its own box.
    const sx = el.offsetWidth > 0 && r.width > 0 ? el.offsetWidth / r.width : 1
    const sy = el.offsetHeight > 0 && r.height > 0 ? el.offsetHeight / r.height : 1
    el.style.setProperty('--_gx', `${Math.round((x - r.left) * sx)}px`)
    el.style.setProperty('--_gy', `${Math.round((y - r.top) * sy)}px`)
    return r
  }
  function flush() {
    frame = 0
    if (pending) place(pending.el, pending.x, pending.y)
    pending = null
  }
  function schedule(el: HTMLElement, x: number, y: number) {
    pending = { el, x, y }
    if (typeof requestAnimationFrame !== 'function') return flush()
    if (!frame) frame = requestAnimationFrame(flush)
  }
  function release() {
    if (pressed) pressed.removeAttribute('data-glass-press')
    pressed = null
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
    }
  }
  const surface = (e: GlassPointerEvent) => (e.currentTarget instanceof HTMLElement ? e.currentTarget : null)

  return {
    pointerenter(e) {
      const el = surface(e)
      if (!el || e.pointerType === 'touch' || !enabled()) return
      el.setAttribute('data-glass-hover', '')
      schedule(el, e.clientX, e.clientY)
    },
    pointermove(e) {
      const el = surface(e)
      if (!el || e.pointerType === 'touch') return
      if (!enabled()) {
        el.removeAttribute('data-glass-hover')
        return
      }
      if (!el.hasAttribute('data-glass-hover')) el.setAttribute('data-glass-hover', '')
      schedule(el, e.clientX, e.clientY)
    },
    pointerleave(e) {
      surface(e)?.removeAttribute('data-glass-hover')
    },
    pointerdown(e) {
      const el = surface(e)
      if (!el || e.button > 0 || !enabled()) return
      release()
      pending = null
      const r = place(el, e.clientX, e.clientY)
      const target = e.target instanceof Element ? e.target : null
      const onSkip = !!(options.skip && target?.closest(options.skip))
      el.style.setProperty('--_swell', String(onSkip ? 1 : glassSwell(el.offsetWidth || r.width, swellPx)))
      el.setAttribute('data-glass-press', '')
      pressed = el
      window.addEventListener('pointerup', release, true)
      window.addEventListener('pointercancel', release, true)
    },
    destroy() {
      release()
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
      frame = 0
      pending = null
    },
  }
}
