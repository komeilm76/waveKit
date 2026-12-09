import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export type IntersectHandler = (isIntersecting: boolean, entries: IntersectionObserverEntry[], observer: IntersectionObserver) => void
export interface IntersectOptions {
  handler: IntersectHandler
  /** IntersectionObserver options (`root`, `rootMargin`, `threshold`). */
  options?: IntersectionObserverInit
}
export type IntersectValue = IntersectHandler | IntersectOptions | null | undefined | false

const KEY = Symbol('wk-intersect')
interface State {
  value: IntersectValue
  observer: IntersectionObserver
  key: string
  initialised: boolean
}

const handlerOf = (v: IntersectValue) => (!v ? null : typeof v === 'function' ? v : v.handler)
const initOf = (v: IntersectValue): IntersectionObserverInit => (v && typeof v === 'object' ? (v.options ?? {}) : {})
/** Observer identity: rebuilt only when the options change, not when an inline handler does. */
const keyOf = (init: IntersectionObserverInit) => JSON.stringify({ m: init.rootMargin ?? '', t: init.threshold ?? 0 })

function observe(el: HTMLElement, value: IntersectValue, modifiers: Partial<Record<string, boolean>>): State | undefined {
  if (!handlerOf(value) || typeof IntersectionObserver === 'undefined') return undefined
  const init = initOf(value)
  const state = { value, key: keyOf(init), initialised: false } as State
  state.observer = new IntersectionObserver((entries, observer) => {
    const isIntersecting = entries.some((e) => e.isIntersecting)
    const first = !state.initialised
    state.initialised = true
    const handler = handlerOf(state.value)
    // `.quiet`: skip the report the observer always makes when it starts.
    // `.once`: report only the first time it becomes visible, then stop.
    if (handler && !(modifiers.quiet && first) && !(modifiers.once && !isIntersecting)) handler(isIntersecting, entries, observer)
    if (modifiers.once && isIntersecting) {
      observer.disconnect()
      setState(el, KEY, undefined)
    }
  }, init)
  state.observer.observe(el)
  return state
}

/**
 * `v-intersect` — IntersectionObserver as a directive:
 *
 *   <div v-intersect="(visible) => (shown = visible)" />
 *   <img v-intersect.once="load" />                      first time visible only
 *   <div v-intersect.quiet="onChange" />                 skip the initial report
 *   <div v-intersect="{ handler, options: { threshold: [0, 0.5, 1], rootMargin: '0px 0px -20%' } }" />
 *
 * An inline handler (new function every render) is swapped in place: the observer, `.once` and
 * `.quiet` state survive re-renders (re-creating the observer would report the initial state again).
 * Without IntersectionObserver (SSR, very old browsers) nothing is reported.
 */
export const vIntersect: Directive<HTMLElement, IntersectValue> = {
  mounted(el, binding) {
    setState(el, KEY, observe(el, binding.value, binding.modifiers))
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (!handlerOf(binding.value)) {
      state?.observer.disconnect()
      setState(el, KEY, undefined)
      return
    }
    if (state && state.key === keyOf(initOf(binding.value))) {
      state.value = binding.value
      return
    }
    // Options changed (or the value was off and is now on). A spent `.once` stays spent.
    if (!state && binding.modifiers.once && handlerOf(binding.oldValue)) return
    state?.observer.disconnect()
    setState(el, KEY, observe(el, binding.value, binding.modifiers))
  },
  unmounted(el) {
    stateOf<State>(el, KEY)?.observer.disconnect()
    setState(el, KEY, undefined)
  },
}
