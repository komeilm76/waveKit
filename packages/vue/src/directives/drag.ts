import { dragSlop, suppressNextClick } from '@wavekit/core'
import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface DragPosition {
  /** Current offset from the element's laid-out position, px. */
  x: number
  y: number
  /** Movement since the drag started, px. */
  dx: number
  dy: number
  /** `pointer` or `keyboard`. */
  source: 'pointer' | 'keyboard'
  /** End only: the drag was cancelled (Escape / pointercancel) and snapped back. */
  cancelled?: boolean
}
export interface DragOptions {
  /** Default `both`. */
  axis?: 'x' | 'y' | 'both'
  /** Keep the element inside its parent, the viewport, a selector's element, or an element. */
  bounds?: 'parent' | 'viewport' | string | HTMLElement
  /** Snap the offset to a grid, px (`[x, y]` for different steps). */
  grid?: number | [number, number]
  /** Only presses on this selector (inside the element) start a drag. `.handle` = `[data-drag-handle]`. */
  handle?: string
  /** Presses on these never start a drag. Default: form controls, links, `[contenteditable]`, `[data-drag-cancel]`. */
  cancel?: string
  disabled?: boolean
  /** Controlled offset (applied whenever it changes while not dragging). */
  position?: { x: number; y: number }
  onStart?: (p: DragPosition) => void
  onMove?: (p: DragPosition) => void
  onEnd?: (p: DragPosition) => void
}
export type DragValue = DragOptions | null | undefined | false | true

const KEY = Symbol('wk-drag')
const CANCEL = 'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [data-drag-cancel]'
const KEY_STEP = 8

interface State {
  options: DragOptions | null
  offset: { x: number; y: number }
  dragging: boolean
  sync: () => void
  stop: () => void
}

function optionsOf(v: DragValue, m: Partial<Record<string, boolean>>): DragOptions | null {
  if (v === false || v === null) return null
  const o: DragOptions = typeof v === 'object' && v ? { ...v } : {}
  if (o.disabled) return null
  o.axis ??= m.x ? 'x' : m.y ? 'y' : 'both'
  o.bounds ??= m.parent ? 'parent' : m.viewport ? 'viewport' : undefined
  o.handle ??= m.handle ? '[data-drag-handle]' : undefined
  return o
}

/**
 * `v-drag` — move an element with the pointer or the keyboard (a draggable panel, a sticker, a
 * picture-in-picture window). It moves with the CSS `translate` property, so your own `transform`
 * still applies.
 *
 *   <div v-drag />                                         free
 *   <div v-drag.x.parent />                                horizontal, inside its parent
 *   <div v-drag.handle><header data-drag-handle>…</header>…</div>
 *   <div v-drag="{ grid: 24, bounds: 'viewport', onEnd: save }" />
 *
 * Precision, as WaveKit's other drags:
 *  - Nothing moves before the per-pointer slop (4 px mouse, 6 px pen, 8 px touch), and the movement
 *    starts where the slop ended (no jump). One pointer at a time.
 *  - Touch: the page keeps pinch-zoom (`touch-action: pinch-zoom` on the handle, `pan-y`/`pan-x`
 *    for one axis, so the other axis still scrolls). Free dragging on touch blocks scrolling over
 *    the element: use a handle for large elements.
 *  - The click after a drag is swallowed; presses on form controls and links don't start a drag.
 *  - Escape or a `pointercancel` snaps back to where the drag started.
 *  - Keyboard: when the element is focused (give it `tabindex="0"` and an `aria-label`), the arrow
 *    keys move it by 8 px (the grid step with `grid`), ×4 with Shift.
 */
export const vDrag: Directive<HTMLElement, DragValue> = {
  mounted(el, binding) {
    const state: State = { options: optionsOf(binding.value, binding.modifiers), offset: { x: 0, y: 0 }, dragging: false, sync: () => {}, stop: () => {} }
    let press: { id: number; type: string; x: number; y: number; slop: number; from: { x: number; y: number }; range: Range | null } | null = null
    let base = { x: 0, y: 0 }
    type Range = { minX: number; maxX: number; minY: number; maxY: number }

    const apply = () => {
      el.style.translate = state.offset.x || state.offset.y ? `${state.offset.x}px ${state.offset.y}px` : ''
    }
    const boundsRect = (o: DragOptions): DOMRect | { left: number; top: number; right: number; bottom: number } | null => {
      if (!o.bounds) return null
      if (o.bounds === 'viewport') return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
      const b = o.bounds === 'parent' ? el.parentElement : typeof o.bounds === 'string' ? document.querySelector(o.bounds) : o.bounds
      return b?.getBoundingClientRect() ?? null
    }
    /** The allowed offset range, from the element's current box and the bounds. */
    const rangeOf = (o: DragOptions): Range | null => {
      const b = boundsRect(o)
      if (!b) return null
      const r = el.getBoundingClientRect()
      const { x, y } = state.offset
      return { minX: x + b.left - r.left, maxX: x + b.right - r.right, minY: y + b.top - r.top, maxY: y + b.bottom - r.bottom }
    }
    const constrain = (o: DragOptions, x: number, y: number, range: Range | null) => {
      const [gx, gy] = Array.isArray(o.grid) ? o.grid : [o.grid ?? 0, o.grid ?? 0]
      if (gx > 0) x = Math.round(x / gx) * gx
      if (gy > 0) y = Math.round(y / gy) * gy
      if (range) {
        // Clamp onto the grid inside the range (a snapped value may sit just outside).
        const fit = (v: number, min: number, max: number, g: number) => {
          if (max < min) return min
          let c = Math.min(Math.max(v, min), max)
          if (g > 0 && c !== v) c = c > v ? Math.ceil(min / g) * g : Math.floor(max / g) * g
          return Math.min(Math.max(c, min), max)
        }
        x = fit(x, range.minX, range.maxX, gx)
        y = fit(y, range.minY, range.maxY, gy)
      }
      if (o.axis === 'x') y = state.offset.y
      if (o.axis === 'y') x = state.offset.x
      return { x, y }
    }
    const report = (source: DragPosition['source'], from: { x: number; y: number }, cancelled?: boolean): DragPosition => ({
      x: state.offset.x,
      y: state.offset.y,
      dx: state.offset.x - from.x,
      dy: state.offset.y - from.y,
      source,
      ...(cancelled ? { cancelled } : {}),
    })
    const touchAction = () => {
      const o = state.options
      const value = !o ? '' : o.axis === 'x' ? 'pan-y pinch-zoom' : o.axis === 'y' ? 'pan-x pinch-zoom' : 'pinch-zoom'
      const targets = o?.handle ? [...el.querySelectorAll<HTMLElement>(o.handle)] : [el]
      for (const t of targets) t.style.touchAction = value
    }

    const finish = (e: PointerEvent | null, cancelled: boolean) => {
      if (!press) return
      const { from } = press
      const wasDragging = state.dragging
      press = null
      state.dragging = false
      el.removeAttribute('data-wk-dragging')
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('lostpointercapture', onCancel)
      document.removeEventListener('keydown', onEscape, true)
      if (!wasDragging) return
      if (cancelled) {
        state.offset = { ...from }
        apply()
      } else if (e) suppressNextClick(el)
      state.options?.onEnd?.(report('pointer', from, cancelled))
    }
    const onDown = (e: PointerEvent) => {
      const o = state.options
      if (!o || press || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
      const t = e.target as Element
      if (o.handle && !t.closest(o.handle)) return
      if (t.closest(o.cancel ?? CANCEL) && t !== el) return
      press = { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, slop: dragSlop(e.pointerType), from: { ...state.offset }, range: rangeOf(o) }
      el.addEventListener('pointermove', onMove)
      el.addEventListener('pointerup', onUp)
      el.addEventListener('pointercancel', onCancel)
      document.addEventListener('keydown', onEscape, true)
      // Before the slop the pointer isn't captured: moves outside the element are still seen once
      // captured; until then a fast flick that leaves the element simply doesn't start a drag.
    }
    const onMove = (e: PointerEvent) => {
      const o = state.options
      if (!press || e.pointerId !== press.id || !o) return
      const dx = e.clientX - press.x
      const dy = e.clientY - press.y
      if (!state.dragging) {
        const dist = Math.hypot(dx, dy)
        if (dist < press.slop) return
        // One axis on touch/pen: movement mostly across is the page scrolling, not a drag. (A mouse
        // never scrolls the page, so a slightly diagonal mouse drag still drags.)
        const across = (o.axis === 'x' && Math.abs(dy) > Math.abs(dx)) || (o.axis === 'y' && Math.abs(dx) > Math.abs(dy))
        if (across && press.type !== 'mouse') return finish(null, true)
        state.dragging = true
        // Start from where the slop ended, so the element doesn't jump by the slop distance.
        base = { x: (dx / dist) * press.slop, y: (dy / dist) * press.slop }
        el.setPointerCapture?.(e.pointerId)
        el.addEventListener('lostpointercapture', onCancel)
        el.setAttribute('data-wk-dragging', '')
        o.onStart?.(report('pointer', press.from))
      }
      state.offset = constrain(o, press.from.x + dx - base.x, press.from.y + dy - base.y, press.range)
      apply()
      o.onMove?.(report('pointer', press.from))
    }
    const onUp = (e: PointerEvent) => {
      if (press && e.pointerId === press.id) finish(e, false)
    }
    const onCancel = (e: PointerEvent) => {
      if (press && e.pointerId === press.id) finish(null, true)
    }
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !state.dragging) return
      e.stopPropagation()
      finish(null, true)
    }
    const onKeydown = (e: KeyboardEvent) => {
      const o = state.options
      if (!o || e.target !== el || state.dragging) return
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!dir || (o.axis === 'x' && dir[0] === 0) || (o.axis === 'y' && dir[1] === 0)) return
      e.preventDefault()
      const [gx, gy] = Array.isArray(o.grid) ? o.grid : [o.grid ?? 0, o.grid ?? 0]
      const k = e.shiftKey ? 4 : 1
      const from = { ...state.offset }
      const x = from.x + dir[0]! * (gx || KEY_STEP) * k
      const y = from.y + dir[1]! * (gy || KEY_STEP) * k
      state.offset = constrain(o, x, y, rangeOf(o))
      if (state.offset.x === from.x && state.offset.y === from.y) return
      apply()
      const p = report('keyboard', from)
      o.onStart?.(p)
      o.onMove?.(p)
      o.onEnd?.(p)
    }
    state.sync = () => {
      const p = state.options?.position
      if (p && !state.dragging && (p.x !== state.offset.x || p.y !== state.offset.y)) {
        state.offset = { x: p.x, y: p.y }
        apply()
      }
      touchAction()
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('keydown', onKeydown)
    state.stop = () => {
      finish(null, true)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('keydown', onKeydown)
    }
    state.sync()
    setState(el, KEY, state)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (!state) return
    state.options = optionsOf(binding.value, binding.modifiers)
    state.sync()
  },
  beforeUnmount(el) {
    stateOf<State>(el, KEY)?.stop()
    setState(el, KEY, undefined)
  },
}
