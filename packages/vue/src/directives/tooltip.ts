import { computePosition, getDirection, getViewportRect, resolveColorMode, resolveReducedMotion, themeScope, type Placement } from '@wavekit/core'
import type { Directive } from 'vue'
import { configFor } from '../context.ts'
import { setState, stateOf } from './env.ts'

export interface TooltipOptions {
  text: string
  /** Default `top` (or the directive arg: `v-tooltip:bottom-start`). Flips and shifts to stay on screen. */
  placement?: Placement
  /** Hover delay in ms. Default 400 (as WTooltip). */
  delay?: number
  disabled?: boolean
  /** Gap to the trigger, px. Default 8. */
  offset?: number
}
export type TooltipValue = string | TooltipOptions | null | undefined | false

const KEY = Symbol('wk-tooltip')
let uid = 0

interface State {
  value: TooltipValue
  arg: string | undefined
  tip: HTMLElement
  open: boolean
  stop: () => void
  hide: () => void
  refresh: () => void
}

const optionsOf = (v: TooltipValue): TooltipOptions | null => {
  const o = !v ? null : typeof v === 'string' ? { text: v } : v
  return o && o.text && !o.disabled ? o : null
}
const PLACEMENTS = new Set(['top', 'bottom', 'left', 'right'].flatMap((s) => [s, `${s}-start`, `${s}-end`]))

/**
 * `v-tooltip` — a plain tooltip with no wrapper element, for icon buttons and dense UIs:
 *
 *   <WIconButton v-tooltip="'Delete'" aria-label="Delete" … />
 *   <button v-tooltip:bottom="'Copy link'">…</button>
 *   <span v-tooltip="{ text: status, placement: 'right', delay: 0 }">…</span>
 *
 * Same look and behaviour as `<WTooltip>` (plain): shows after a hover delay with mouse or pen, at
 * once on keyboard focus (`:focus-visible`, not on click-focus), on touch after a long-press (then
 * hides 1.5 s after release); Escape and pressing the trigger hide it. It describes the trigger
 * (`aria-describedby`) and re-creates the nearest WThemeProvider's theme on the teleported surface.
 * Empty text or `disabled` turns it off. Rich / interactive tooltips need the component.
 */
export const vTooltip: Directive<HTMLElement, TooltipValue> = {
  mounted(el, binding) {
    const instance = binding.instance
    const tip = document.createElement('div')
    tip.id = `wk-vtooltip-${++uid}`
    tip.setAttribute('role', 'tooltip')
    tip.className = 'wk-tooltip wk-tooltip--top'
    tip.style.display = 'none'
    document.body.appendChild(tip)
    const state: State = { value: binding.value, arg: binding.arg, tip, open: false, stop: () => {}, hide: () => {}, refresh: () => {} }

    let showTimer: ReturnType<typeof setTimeout> | null = null
    let hideTimer: ReturnType<typeof setTimeout> | null = null
    let longPress: ReturnType<typeof setTimeout> | null = null
    let leaveTimer: ReturnType<typeof setTimeout> | null = null
    const clear = () => {
      for (const t of [showTimer, hideTimer, longPress]) if (t) clearTimeout(t)
      showTimer = hideTimer = longPress = null
    }
    const placement = (): Placement => {
      const o = optionsOf(state.value)
      if (o?.placement) return o.placement
      return state.arg && PLACEMENTS.has(state.arg) ? (state.arg as Placement) : 'top'
    }
    const place = () => {
      if (!state.open) return
      const r = el.getBoundingClientRect()
      const res = computePosition({ x: r.left, y: r.top, width: r.width, height: r.height }, { width: tip.offsetWidth, height: tip.offsetHeight }, getViewportRect(), {
        placement: placement(),
        offset: optionsOf(state.value)?.offset ?? 8,
        padding: 4,
      })
      tip.style.left = `${res.x}px`
      tip.style.top = `${res.y}px`
      tip.style.transformOrigin = res.origin
      tip.className = `wk-tooltip wk-tooltip--${res.side}${tip.classList.contains('wk-tooltip-enter-active') ? ' wk-tooltip-enter-active' : ''}`
    }
    /** Theme scope of the nearest provider (dark / branded sections), as on WTooltip's surface. */
    const applyScope = () => {
      const config = configFor(el, instance)
      const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches
      const scope = themeScope(config, resolveColorMode(config.theme, mq('(prefers-color-scheme: dark)')), resolveReducedMotion(config.reducedMotion, mq('(prefers-reduced-motion: reduce)')))
      for (const [k, v] of Object.entries(scope.attrs)) {
        if (v === undefined) tip.removeAttribute(k)
        else tip.setAttribute(k, v)
      }
      for (const [k, v] of Object.entries(scope.style ?? {})) tip.style.setProperty(k, v)
      tip.dir = getDirection(el)
    }
    const listen = (on: boolean) => {
      const method = on ? 'addEventListener' : 'removeEventListener'
      window[method]('scroll', place, { passive: true, capture: true })
      window[method]('resize', place, { passive: true })
      // Window capture: runs before the Esc handling of a dialog / menu around the trigger, so one
      // Esc dismisses only the tooltip (the top-most layer).
      window[method]('keydown', onKey as EventListener, true)
    }
    const open = () => {
      const o = optionsOf(state.value)
      if (!o || state.open) return
      if (leaveTimer) clearTimeout(leaveTimer)
      state.open = true
      tip.textContent = o.text
      applyScope()
      tip.style.display = ''
      tip.classList.remove('wk-tooltip-leave-active', 'wk-tooltip-leave-to')
      tip.classList.add('wk-tooltip-enter-from', 'wk-tooltip-enter-active')
      place()
      requestAnimationFrame(() => {
        tip.classList.remove('wk-tooltip-enter-from')
        leaveTimer = setTimeout(() => tip.classList.remove('wk-tooltip-enter-active'), 400)
      })
      listen(true)
    }
    const close = () => {
      clear()
      if (!state.open) return
      state.open = false
      listen(false)
      if (leaveTimer) clearTimeout(leaveTimer)
      tip.classList.remove('wk-tooltip-enter-from', 'wk-tooltip-enter-active')
      tip.classList.add('wk-tooltip-leave-active', 'wk-tooltip-leave-to')
      // The leave transition is ≤ 100 ms (short2); jsdom/no-CSS environments never fire transitionend.
      leaveTimer = setTimeout(() => {
        tip.classList.remove('wk-tooltip-leave-active', 'wk-tooltip-leave-to')
        if (!state.open) tip.style.display = 'none'
      }, 150)
    }
    const show = (delay: number) => {
      if (!optionsOf(state.value)) return
      clear()
      showTimer = setTimeout(open, delay)
    }
    const hide = (delay = 0) => {
      if (showTimer) clearTimeout(showTimer)
      if (hideTimer) clearTimeout(hideTimer)
      hideTimer = setTimeout(close, delay)
    }
    state.hide = close
    state.refresh = () => {
      const o = optionsOf(state.value)
      if (!o) close()
      else if (state.open) {
        tip.textContent = o.text
        place()
      }
    }

    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') show(optionsOf(state.value)?.delay ?? 400)
    }
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') hide(100)
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return close()
      clear()
      longPress = setTimeout(open, 500)
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      if (longPress) clearTimeout(longPress)
      longPress = null
      if (state.open) hide(1500)
    }
    const onFocusIn = () => {
      if (!el.matches || el.matches(':focus-visible')) show(0)
    }
    const onFocusOut = () => hide()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !state.open || e.isComposing) return
      e.stopPropagation()
      close()
    }
    const onContextMenu = (e: Event) => {
      if (state.open) e.preventDefault() // the long-press that opened it must not also open the menu
    }
    const passive = { passive: true } as const
    el.addEventListener('pointerenter', onEnter, passive)
    el.addEventListener('pointerleave', onLeave, passive)
    el.addEventListener('pointerdown', onDown, passive)
    el.addEventListener('pointerup', onUp, passive)
    el.addEventListener('pointercancel', clear, passive)
    el.addEventListener('focusin', onFocusIn)
    el.addEventListener('focusout', onFocusOut)
    el.addEventListener('contextmenu', onContextMenu)
    el.setAttribute('aria-describedby', [el.getAttribute('aria-describedby'), tip.id].filter(Boolean).join(' '))

    state.stop = () => {
      clear()
      if (leaveTimer) clearTimeout(leaveTimer)
      listen(false)
      el.removeEventListener('pointerenter', onEnter)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', clear)
      el.removeEventListener('focusin', onFocusIn)
      el.removeEventListener('focusout', onFocusOut)
      el.removeEventListener('contextmenu', onContextMenu)
      const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((x) => x && x !== tip.id)
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '))
      else el.removeAttribute('aria-describedby')
      tip.remove()
    }
    setState(el, KEY, state)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (!state) return
    state.value = binding.value
    state.arg = binding.arg
    // Vue re-patches a bound `aria-describedby` from the template: keep the tooltip's id in it.
    const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
    if (!ids.includes(state.tip.id)) el.setAttribute('aria-describedby', [...ids, state.tip.id].join(' '))
    state.refresh()
  },
  beforeUnmount(el) {
    stateOf<State>(el, KEY)?.stop()
    setState(el, KEY, undefined)
  },
}
