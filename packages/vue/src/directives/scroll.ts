import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface ScrollPosition {
  x: number
  y: number
}
export type ScrollHandler = (e: Event, position: ScrollPosition) => void
export interface ScrollOptions {
  handler: ScrollHandler
  /** CSS selector of the scroll container (instead of the window). */
  target?: string
}
export type ScrollValue = ScrollHandler | ScrollOptions | null | undefined | false

const KEY = Symbol('wk-scroll')
interface State {
  value: ScrollValue
  stop: () => void
}
const handlerOf = (v: ScrollValue) => (!v ? null : typeof v === 'function' ? v : v.handler)

/**
 * `v-scroll` — listen to scrolling:
 *
 *   <div v-scroll="(e, { y }) => (elevated = y > 0)" />     the window
 *   <div v-scroll.self="onScroll" class="scroller" />       the element itself
 *   <div v-scroll="{ handler, target: '#main' }" />         another container
 *
 * Passive listener; the handler gets the position of the scrolled element (or the window).
 * `.raf` batches calls to one per animation frame (for handlers that write styles).
 */
export const vScroll: Directive<HTMLElement, ScrollValue> = {
  mounted(el, binding) {
    const value = binding.value
    if (!handlerOf(value)) return
    const selector = value && typeof value === 'object' ? value.target : (binding.arg ?? undefined)
    const target: Element | Window | null = binding.modifiers.self ? el : selector ? document.querySelector(selector) : window
    if (!target) return
    const state = { value } as State
    const position = (): ScrollPosition => (target === window ? { x: window.scrollX, y: window.scrollY } : { x: (target as Element).scrollLeft, y: (target as Element).scrollTop })
    let frame: number | null = null
    let last: Event | null = null
    const onScroll = (e: Event) => {
      if (!binding.modifiers.raf || typeof requestAnimationFrame !== 'function') {
        handlerOf(state.value)?.(e, position())
        return
      }
      last = e
      if (frame !== null) return
      frame = requestAnimationFrame(() => {
        frame = null
        if (last) handlerOf(state.value)?.(last, position())
      })
    }
    target.addEventListener('scroll', onScroll, { passive: true })
    state.stop = () => {
      target.removeEventListener('scroll', onScroll)
      if (frame !== null) cancelAnimationFrame(frame)
    }
    setState(el, KEY, state)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (state) state.value = binding.value
  },
  unmounted(el) {
    stateOf<State>(el, KEY)?.stop()
    setState(el, KEY, undefined)
  },
}
