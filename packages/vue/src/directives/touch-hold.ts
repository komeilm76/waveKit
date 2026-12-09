import { dragSlop, suppressNextClick } from '@wavekit/core'
import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export type TouchHoldHandler = (e: PointerEvent) => void
export interface TouchHoldOptions {
  handler: TouchHoldHandler
  /** Hold time in ms. Default 500 (Android's long-press timeout). */
  duration?: number
  /** Called when a press starts (e.g. to show progress) and when it ends without a hold. */
  start?: (e: PointerEvent) => void
  cancel?: () => void
}
export type TouchHoldValue = TouchHoldHandler | TouchHoldOptions | null | undefined | false

const KEY = Symbol('wk-touch-hold')
/** Presses already claimed by a nested v-touch-hold (the innermost element wins). */
const claimed = new WeakSet<Event>()

interface State {
  value: TouchHoldValue
  stop: () => void
}
const optionsOf = (v: TouchHoldValue): TouchHoldOptions | null => (!v ? null : typeof v === 'function' ? { handler: v } : v)

/**
 * `v-touch-hold` — long press:
 *
 *   <div v-touch-hold="openActions" />
 *   <div v-touch-hold="{ handler: select, duration: 400 }" />
 *   <div v-touch-hold.mouse="openActions" />     mouse presses count too (touch and pen always do)
 *
 *  - Cancelled when the finger moves past the tap slop (8 px touch, 6 px pen, 4 px mouse — the same
 *    as every WaveKit drag), when a second finger lands, or when the browser takes over for a scroll.
 *  - While pressing, the iOS callout and text selection are suppressed. After a hold, the click that
 *    follows the release and Android's long-press `contextmenu` are swallowed, so a hold never also
 *    activates the element.
 *  - Nested holds: the innermost claims the press.
 *  - Re-rendering with a new inline handler doesn't cancel a press in progress.
 *  - Not keyboard accessible by nature: offer the same action through a menu or button.
 */
export const vTouchHold: Directive<HTMLElement, TouchHoldValue> = {
  mounted(el, binding) {
    if (!optionsOf(binding.value)) return
    const state = { value: binding.value } as State
    const allowMouse = Boolean(binding.modifiers.mouse)
    let timer: ReturnType<typeof setTimeout> | null = null
    let press: { id: number; x: number; y: number; slop: number } | null = null
    let held = false
    let saved: { callout: string; select: string } | null = null
    const style = el.style as CSSStyleDeclaration & { webkitTouchCallout?: string; webkitUserSelect?: string }

    const lock = () => {
      saved = { callout: style.webkitTouchCallout ?? '', select: style.userSelect }
      style.webkitTouchCallout = 'none'
      style.userSelect = 'none'
      style.webkitUserSelect = 'none'
    }
    const unlock = () => {
      if (!saved) return
      style.webkitTouchCallout = saved.callout
      style.userSelect = saved.select
      style.webkitUserSelect = saved.select
      saved = null
    }
    const end = (cancelled: boolean) => {
      if (timer) clearTimeout(timer)
      timer = null
      if (press && cancelled && !held) optionsOf(state.value)?.cancel?.()
      press = null
      unlock()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
    }
    const onDown = (e: PointerEvent) => {
      if (claimed.has(e)) return
      if (press) {
        end(true) // a second finger: a pinch, not a hold
        return
      }
      if (e.pointerType === 'mouse' && (!allowMouse || e.button !== 0)) return
      const o = optionsOf(state.value)
      if (!o) return
      claimed.add(e)
      held = false
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: dragSlop(e.pointerType) }
      lock()
      o.start?.(e)
      timer = setTimeout(() => {
        timer = null
        held = true
        optionsOf(state.value)?.handler(e)
      }, o.duration ?? 500)
      window.addEventListener('pointermove', onMove, { passive: true })
      window.addEventListener('pointerup', onUp, { passive: true })
      window.addEventListener('pointercancel', onCancel, { passive: true })
    }
    const onMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slop) end(true)
    }
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return
      const wasHeld = held
      end(!wasHeld)
      if (wasHeld) {
        suppressNextClick(el)
        setTimeout(() => (held = false), 300) // a late contextmenu still counts; a later right-click doesn't
      }
    }
    const onCancel = (e: PointerEvent) => {
      if (press && e.pointerId === press.id) end(true)
    }
    // Android opens the context menu on long-press (and some browsers right after our hold fires).
    const onContextMenu = (e: Event) => {
      if (press || held) e.preventDefault()
    }
    el.addEventListener('pointerdown', onDown, { passive: true })
    el.addEventListener('contextmenu', onContextMenu)
    state.stop = () => {
      end(false)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('contextmenu', onContextMenu)
    }
    setState(el, KEY, state)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (state && optionsOf(binding.value)) state.value = binding.value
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
