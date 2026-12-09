import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface ClickOutsideOptions {
  handler: (e: MouseEvent | PointerEvent) => void
  /** More elements that count as "inside" (an activator button, a teleported popup…). */
  include?: () => ReadonlyArray<Element | null | undefined>
  /**
   * Only interactions that *start* while this returns true count (e.g. `() => open.value`).
   * Checked at press time, so the click that opens a v-show'd panel cannot immediately close it.
   */
  enabled?: () => boolean
}
export type ClickOutsideValue = ClickOutsideOptions['handler'] | ClickOutsideOptions | null | undefined | false

const KEY = Symbol('wk-click-outside')
/** iOS Safari doesn't fire `click` on non-interactive elements: fall back to the touch release. */
const IOS_CLICK_GRACE = 350

interface State {
  value: ClickOutsideValue
  pressedOutside: boolean
  touchFallback: ReturnType<typeof setTimeout> | null
  remove: () => void
}

const options = (v: ClickOutsideValue): ClickOutsideOptions | null => (!v ? null : typeof v === 'function' ? { handler: v } : v)

/** composedPath sees through shadow roots and is captured at dispatch, before handlers mutate the DOM. */
function isOutside(e: Event, el: Element, o: ClickOutsideOptions): boolean {
  const path = e.composedPath()
  const inside = [el, ...(o.include?.() ?? [])].filter(Boolean) as Element[]
  if (path.length) return !inside.some((x) => path.includes(x))
  const t = e.target as Node | null
  return !inside.some((x) => t && x.contains(t))
}

/**
 * `v-click-outside` — call a handler when the user clicks (or taps, or long-presses) outside the
 * element:
 *
 *   <div v-click-outside="close" />
 *   <div v-click-outside="{ handler: close, include: () => [activator], enabled: () => open }" />
 *
 * Precise about *which* interactions count:
 *  - The press must start outside as well: a text selection dragged from inside to outside, or a
 *    slider thumb released outside, is not an outside click.
 *  - A touch scroll is not a tap (the browser sends `pointercancel`, then no click).
 *  - The handler runs after the click has reached its target (deferred a task), so clicking another
 *    menu's activator opens it first and this one closes second.
 *  - Long-press (`contextmenu`) and middle clicks count; the right-click's `auxclick` is not counted
 *    twice.
 *  - Works across shadow DOM (`composedPath`), and on iOS for taps on non-clickable areas.
 */
export const vClickOutside: Directive<HTMLElement, ClickOutsideValue> = {
  mounted(el, binding) {
    const state: State = { value: binding.value, pressedOutside: false, touchFallback: null, remove: () => {} }
    const fire = (e: MouseEvent | PointerEvent) => {
      const o = options(state.value)
      if (!o) return
      setTimeout(() => {
        if (!el.isConnected) return
        o.handler(e)
      }, 0)
    }
    const onDown = (e: PointerEvent) => {
      const o = options(state.value)
      state.pressedOutside = Boolean(o && (o.enabled?.() ?? true) && isOutside(e, el, o))
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !state.pressedOutside) return
      const o = options(state.value)
      if (!o || !isOutside(e, el, o)) return
      if (state.touchFallback) clearTimeout(state.touchFallback)
      state.touchFallback = setTimeout(() => {
        state.touchFallback = null
        if (!state.pressedOutside) return
        state.pressedOutside = false
        fire(e)
      }, IOS_CLICK_GRACE)
    }
    const onClick = (e: MouseEvent) => {
      if (state.touchFallback) clearTimeout(state.touchFallback)
      state.touchFallback = null
      const o = options(state.value)
      const pressed = state.pressedOutside
      state.pressedOutside = false
      if (o && pressed && isOutside(e, el, o)) fire(e)
    }
    const onAux = (e: MouseEvent) => {
      if (e.button !== 2) onClick(e)
    }
    // A touch long-press opens the context menu without a click.
    const onContextMenu = (e: MouseEvent) => {
      const o = options(state.value)
      if (o && (o.enabled?.() ?? true) && isOutside(e, el, o)) {
        state.pressedOutside = false
        fire(e)
      }
    }
    const opts = { capture: true, passive: true } as const
    document.addEventListener('pointerdown', onDown, opts)
    document.addEventListener('pointerup', onUp, opts)
    document.addEventListener('click', onClick, opts)
    document.addEventListener('auxclick', onAux, opts)
    document.addEventListener('contextmenu', onContextMenu, opts)
    state.remove = () => {
      if (state.touchFallback) clearTimeout(state.touchFallback)
      document.removeEventListener('pointerdown', onDown, opts)
      document.removeEventListener('pointerup', onUp, opts)
      document.removeEventListener('click', onClick, opts)
      document.removeEventListener('auxclick', onAux, opts)
      document.removeEventListener('contextmenu', onContextMenu, opts)
    }
    setState(el, KEY, state)
  },
  // Inline handlers change on every render: swap the value, keep the listeners and any press in flight.
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (state) state.value = binding.value
  },
  beforeUnmount(el) {
    stateOf<State>(el, KEY)?.remove()
    setState(el, KEY, undefined)
  },
}
