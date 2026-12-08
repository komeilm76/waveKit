import { supportsScrollTimeline } from '@wavekit/core'
import type { Directive } from 'vue'

const KEY = Symbol('wk-reveal')
type Host = HTMLElement & { [KEY]?: IntersectionObserver }
export type RevealPreset = 'fade-in-up' | 'fade-in' | 'scale-in' | 'blur-in' | 'zoom-in' | 'flip-in-x' | 'fade-in-left' | 'fade-in-right'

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
 */
export const vReveal: Directive<Host, RevealPreset | undefined> = {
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
      ([entry]) => {
        if (!entry?.isIntersecting) return
        el.classList.add('wk-reveal--in')
        io.disconnect()
      },
      { threshold: 0.15, rootMargin: '0px 0px -5% 0px' },
    )
    io.observe(el)
    el[KEY] = io
  },
  updated(el, binding) {
    el.style.setProperty('--wk-reveal-name', `wk-${binding.value ?? 'fade-in-up'}`)
  },
  unmounted(el) {
    el[KEY]?.disconnect()
  },
}
