import { attachRipple } from '@wavekit/core'
import type { Directive } from 'vue'

const DETACH = Symbol('wk-ripple')
type Host = HTMLElement & { [DETACH]?: () => void; __wkRippleDisabled?: boolean }

/**
 * `v-ripple` — add WaveKit ripple feedback to any element.
 *   <div v-ripple />                 pointer-origin ripple
 *   <div v-ripple.centered />        always from the centre
 *   <div v-ripple="isEnabled" />     reactive enable/disable
 */
export const vRipple: Directive<Host, boolean | undefined> = {
  mounted(el, binding) {
    el.__wkRippleDisabled = binding.value === false
    el[DETACH] = attachRipple(el, { centered: Boolean(binding.modifiers.centered), disabled: () => Boolean(el.__wkRippleDisabled) })
  },
  updated(el, binding) {
    el.__wkRippleDisabled = binding.value === false
  },
  beforeUnmount(el) {
    el[DETACH]?.()
  },
}
