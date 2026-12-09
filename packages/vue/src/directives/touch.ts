import { suppressNextClick, swipeIntent } from '@wavekit/core'
import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface SwipeEvent {
  /** Displacement from the start, px (positive = right / down). */
  dx: number
  dy: number
  /** Start and current position (client px). */
  startX: number
  startY: number
  x: number
  y: number
  /** ms since the press. */
  duration: number
  originalEvent: TouchEvent | PointerEvent
}
export interface TouchHandlers {
  left?: (e: SwipeEvent) => void
  right?: (e: SwipeEvent) => void
  up?: (e: SwipeEvent) => void
  down?: (e: SwipeEvent) => void
  start?: (e: SwipeEvent) => void
  move?: (e: SwipeEvent) => void
  end?: (e: SwipeEvent) => void
}
export type TouchValue = (TouchHandlers & { /** Listen on the parent element instead. */ parent?: boolean }) | null | undefined | false

const KEY = Symbol('wk-touch')
interface State {
  value: TouchValue
  target: HTMLElement
  stop: () => void
}

/** Scroll offsets of the press target's ancestors: a native scroll inside is not a swipe. */
function trackScroll(from: EventTarget | null) {
  const origins: Array<[Element, number, number]> = []
  for (let n = from instanceof Element ? from : null; n; n = n.parentElement) origins.push([n, n.scrollLeft, n.scrollTop])
  return () => ({ x: origins.some(([n, l]) => n.scrollLeft !== l), y: origins.some(([n, , t]) => n.scrollTop !== t) })
}

/**
 * `v-touch` — swipe gestures:
 *
 *   <div v-touch="{ left: next, right: previous }" />
 *   <div v-touch="{ up: expand, down: collapse, move: follow }" />
 *   <div v-touch.mouse="{ left: next }" />        mouse and pen drags count too
 *
 * A swipe is decided at release with the same rule as WTabs and WCalendar (core `swipeIntent`):
 * mostly along one axis (1.5×), and either ≥ 48 px within 600 ms or a ≥ 24 px flick at ≥ 0.5 px/ms.
 * It uses touch events (passive), so the page keeps scrolling normally. A swipe on an axis where
 * the page or an inner scroller actually scrolled is ignored, and so is a second finger (pinch).
 * Not keyboard accessible by nature: offer buttons for the same actions.
 */
export const vTouch: Directive<HTMLElement, TouchValue> = {
  mounted(el, binding) {
    const value = binding.value
    if (!value) return
    const target = value.parent && el.parentElement ? el.parentElement : el
    const state = { value, target } as State
    let start: { x: number; y: number; t: number; scrolled: () => { x: boolean; y: boolean } } | null = null
    let activePointer: number | null = null

    const event = (x: number, y: number, t: number, originalEvent: TouchEvent | PointerEvent): SwipeEvent => ({
      dx: x - start!.x,
      dy: y - start!.y,
      startX: start!.x,
      startY: start!.y,
      x,
      y,
      duration: t - start!.t,
      originalEvent,
    })
    const begin = (x: number, y: number, t: number, e: TouchEvent | PointerEvent) => {
      start = { x, y, t, scrolled: trackScroll(e.target) }
      const h = state.value || {}
      h.start?.(event(x, y, t, e))
    }
    const moveTo = (x: number, y: number, t: number, e: TouchEvent | PointerEvent) => {
      if (start) (state.value || {}).move?.(event(x, y, t, e))
    }
    /** Returns true when a swipe handler ran. */
    const finish = (x: number, y: number, t: number, e: TouchEvent | PointerEvent, cancelled = false): boolean => {
      if (!start) return false
      const ev = event(x, y, t, e)
      const scrolled = start.scrolled()
      start = null
      const h = state.value || {}
      h.end?.(ev)
      if (cancelled) return false
      const horizontal = scrolled.x ? 0 : swipeIntent(ev.dx, ev.dy, ev.duration)
      const vertical = scrolled.y ? 0 : swipeIntent(ev.dy, ev.dx, ev.duration)
      const run = horizontal < 0 ? h.left : horizontal > 0 ? h.right : vertical < 0 ? h.up : vertical > 0 ? h.down : undefined
      run?.(ev)
      return Boolean(run)
    }

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0]
      if (e.touches.length > 1) {
        start = null // pinch / two-finger gestures are not swipes
        return
      }
      if (touch) begin(touch.clientX, touch.clientY, e.timeStamp, e)
    }
    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0]
      if (e.touches.length > 1) start = null
      else if (touch) moveTo(touch.clientX, touch.clientY, e.timeStamp, e)
    }
    const onTouchEnd = (e: TouchEvent) => {
      const touch = e.changedTouches[0]
      if (touch && e.touches.length === 0) finish(touch.clientX, touch.clientY, e.timeStamp, e, e.type === 'touchcancel')
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return
      activePointer = e.pointerId
      begin(e.clientX, e.clientY, e.timeStamp, e)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId === activePointer) moveTo(e.clientX, e.clientY, e.timeStamp, e)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointer) return
      activePointer = null
      // A mouse swipe ends with a click on whatever is under the pointer: don't activate it.
      if (finish(e.clientX, e.clientY, e.timeStamp, e, e.type === 'pointercancel')) suppressNextClick(target)
    }

    const passive = { passive: true } as const
    target.addEventListener('touchstart', onTouchStart, passive)
    target.addEventListener('touchmove', onTouchMove, passive)
    target.addEventListener('touchend', onTouchEnd, passive)
    target.addEventListener('touchcancel', onTouchEnd, passive)
    if (binding.modifiers.mouse) {
      target.addEventListener('pointerdown', onPointerDown, passive)
      window.addEventListener('pointermove', onPointerMove, passive)
      window.addEventListener('pointerup', onPointerUp, passive)
      window.addEventListener('pointercancel', onPointerUp, passive)
    }
    state.stop = () => {
      target.removeEventListener('touchstart', onTouchStart)
      target.removeEventListener('touchmove', onTouchMove)
      target.removeEventListener('touchend', onTouchEnd)
      target.removeEventListener('touchcancel', onTouchEnd)
      target.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
    setState(el, KEY, state)
  },
  // Inline handler objects change every render; swapping them must not drop a swipe in progress.
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (state && binding.value) state.value = binding.value
    else if (state) {
      state.stop()
      setState(el, KEY, undefined)
    }
  },
  unmounted(el) {
    stateOf<State>(el, KEY)?.stop()
    setState(el, KEY, undefined)
  },
}
