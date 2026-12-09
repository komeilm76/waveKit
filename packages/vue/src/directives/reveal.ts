import { inViewThresholds, meetsInView, supportsScrollTimeline } from '@wavekit/core'
import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

const KEY = Symbol('wk-reveal')
export type RevealPreset = 'fade-in-up' | 'fade-in' | 'scale-in' | 'blur-in' | 'zoom-in' | 'flip-in-x' | 'fade-in-left' | 'fade-in-right'
const AMOUNT = 0.15

/**
 * `v-reveal` — reveal on scroll with the WaveKit keyframes, two ways with one look:
 *
 *  - Browsers with scroll-driven animations: the keyframe is **scrubbed** by the element's
 *    position (`animation-timeline: view()`), on the compositor, zero JS per frame.
 *  - Others: an IntersectionObserver plays the same keyframe once, time-based.
 *
 *   <section v-reveal />  <img v-reveal="'scale-in'" />  <div v-reveal.once="'blur-in'" />
 *
 * `.once` forces the time-based (play once) behaviour everywhere.
 *
 * - Elements taller than the viewport reveal once they cover 15 % of it (not 15 % of themselves,
 *   which a very tall section never reaches).
 * - Reduced motion: a short fade instead of movement (time-based), or no animation (scrubbed).
 * - SSR: server HTML carries `data-wk-reveal`, so the element starts hidden and doesn't flash before
 *   hydration; without JavaScript (`@media (scripting: none)`) and in print it stays visible.
 */
export const vReveal: Directive<HTMLElement, RevealPreset | undefined> = {
  mounted(el, binding) {
    el.style.setProperty('--wk-reveal-name', `wk-${binding.value ?? 'fade-in-up'}`)
    if (!binding.modifiers.once && supportsScrollTimeline()) {
      el.classList.add('wk-scroll-reveal')
      return
    }
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('wk-reveal', 'wk-reveal--in')
      return
    }
    el.classList.add('wk-reveal')
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => meetsInView(e, AMOUNT))) return
        el.classList.add('wk-reveal--in')
        io.disconnect()
      },
      { threshold: inViewThresholds(el, AMOUNT), rootMargin: '0px 0px -5% 0px' },
    )
    io.observe(el)
    setState(el, KEY, io)
  },
  updated(el, binding) {
    if (binding.value !== binding.oldValue) el.style.setProperty('--wk-reveal-name', `wk-${binding.value ?? 'fade-in-up'}`)
  },
  unmounted(el) {
    stateOf<IntersectionObserver>(el, KEY)?.disconnect()
    setState(el, KEY, undefined)
  },
  getSSRProps() {
    return { 'data-wk-reveal': '' }
  },
}
