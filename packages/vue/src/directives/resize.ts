import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface ResizeSize {
  width: number
  height: number
}
export type ResizeHandler = (size: ResizeSize, entry?: ResizeObserverEntry) => void
export type ResizeValue = ResizeHandler | null | undefined | false

const KEY = Symbol('wk-resize')
interface State {
  value: ResizeValue
  stop: () => void
}

/**
 * `v-resize` — react to size changes:
 *
 *   <div v-resize="({ width }) => (compact = width < 600)" />   the element (ResizeObserver)
 *   <div v-resize.window="onViewport" />                        the window (like `window.onresize`)
 *   <div v-resize.border="fn" />                                border-box instead of content-box
 *   <div v-resize.quiet="fn" />                                 skip the initial call
 *
 * The element form is what layouts usually need (a sidebar collapsing changes the element, not the
 * window). Calls are batched to one per animation frame, with sizes in CSS pixels. The handler is
 * called once on mount with the current size unless `.quiet`.
 */
export const vResize: Directive<HTMLElement, ResizeValue> = {
  mounted(el, binding) {
    if (!binding.value) return
    const state = { value: binding.value } as State
    const m = binding.modifiers
    let first = true
    let frame: number | null = null
    let pending: { size: ResizeSize; entry?: ResizeObserverEntry } | null = null
    const call = (size: ResizeSize, entry?: ResizeObserverEntry) => {
      const quietNow = first && m.quiet
      first = false
      if (quietNow || !state.value) return
      pending = { size, entry }
      if (frame !== null) return
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb: FrameRequestCallback) => setTimeout(() => cb(0), 16) as unknown as number
      frame = raf(() => {
        frame = null
        const p = pending
        pending = null
        if (p && state.value) state.value(p.size, p.entry)
      })
    }
    if (m.window || typeof ResizeObserver === 'undefined') {
      const onResize = () => call({ width: window.innerWidth, height: window.innerHeight })
      window.addEventListener('resize', onResize, { passive: true })
      onResize()
      state.stop = () => window.removeEventListener('resize', onResize)
    } else {
      const ro = new ResizeObserver(([entry]) => {
        if (!entry) return
        const box = m.border ? entry.borderBoxSize?.[0] : entry.contentBoxSize?.[0]
        const size = box ? { width: box.inlineSize, height: box.blockSize } : { width: entry.contentRect.width, height: entry.contentRect.height }
        call(size, entry)
      })
      ro.observe(el)
      state.stop = () => ro.disconnect()
    }
    const stop = state.stop
    state.stop = () => {
      stop()
      if (frame !== null) (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout)(frame)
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
