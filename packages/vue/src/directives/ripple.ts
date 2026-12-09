import { attachRipple } from '@wavekit/core'
import type { Directive } from 'vue'
import { configFor } from '../context.ts'
import { setState, stateOf } from './env.ts'

const KEY = Symbol('wk-ripple')
interface State {
  off: boolean
  centered: boolean
  detach: () => void
}

/**
 * `v-ripple` — add WaveKit ripple feedback to any element.
 *   <div v-ripple />                 pointer-origin ripple
 *   <div v-ripple.centered />        always from the centre
 *   <div v-ripple="isEnabled" />     reactive enable/disable
 *
 * Like the components' ripples it is suppressed when the nearest WThemeProvider (or the plugin) has
 * `ripple: false`, and on a disabled host (`:disabled` or `aria-disabled="true"`).
 */
export const vRipple: Directive<HTMLElement, boolean | undefined> = {
  mounted(el, binding) {
    const state: State = { off: binding.value === false, centered: Boolean(binding.modifiers.centered), detach: () => {} }
    const instance = binding.instance
    state.detach = attachRipple(el, {
      centered: () => state.centered,
      disabled: () => state.off || !configFor(el, instance).ripple || el.matches(':disabled, [aria-disabled="true"]'),
    })
    setState(el, KEY, state)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (!state) return
    state.off = binding.value === false
    state.centered = Boolean(binding.modifiers.centered)
  },
  beforeUnmount(el) {
    stateOf<State>(el, KEY)?.detach()
    setState(el, KEY, undefined)
  },
}
