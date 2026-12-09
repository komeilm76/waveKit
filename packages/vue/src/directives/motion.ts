import { createMotionBinding, poseToStyle, type MotionBinding, type MotionOptions } from '@wavekit/core'
import type { Directive } from 'vue'
import { exitRegistry } from '../motion/presence.ts'
import { motionEnvFor, setState, stateOf } from './env.ts'

const KEY = Symbol('wk-motion')
interface State {
  binding: MotionBinding
  json: string
}

/** Options are often inline literals (a new object every render): compare by content. */
function signature(v: MotionOptions | undefined): string {
  try {
    return JSON.stringify(v ?? {})
  } catch {
    return String(Math.random()) // circular (e.g. an element in inViewOptions): always update
  }
}

/**
 * `v-motion` — the directive form of WMotion for plain elements:
 *
 *   <button v-motion="{ hover: { scale: 1.04 }, press: { scale: 0.96 } }">Buy</button>
 *   <section v-motion="{ initial: { opacity: 0, y: 32 }, inView: { opacity: 1, y: 0 } }" />
 *
 * Exits work inside `<WPresence>`. (Shared layouts / FLIP need the component.)
 *
 * - The motion scheme and reduced-motion policy come from the nearest WThemeProvider.
 * - SSR: the `initial` pose is rendered as inline style, so server HTML doesn't flash the final
 *   state before hydration. The element gets `data-allow-mismatch="style"`: Vue would otherwise warn
 *   in dev when the element also has its own `style` binding.
 */
export const vMotion: Directive<HTMLElement, MotionOptions | undefined> = {
  mounted(el, binding) {
    const b = createMotionBinding(el, binding.value ?? {}, motionEnvFor(el, binding.instance))
    setState<State>(el, KEY, { binding: b, json: signature(binding.value) })
    exitRegistry.set(el, () => b.exit())
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (!state) return
    const json = signature(binding.value)
    if (json === state.json) return
    state.json = json
    state.binding.update(binding.value ?? {})
  },
  unmounted(el) {
    stateOf<State>(el, KEY)?.binding.destroy()
    setState(el, KEY, undefined)
  },
  getSSRProps(binding) {
    const initial = binding.value?.initial
    if (!initial) return {}
    return { style: poseToStyle(initial), 'data-allow-mismatch': 'style' }
  },
}
