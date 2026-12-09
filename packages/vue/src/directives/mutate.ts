import type { Directive } from 'vue'
import { setState, stateOf } from './env.ts'

export interface MutateOptions {
  handler: MutationCallback
  /** MutationObserver options; overrides the modifiers. */
  options?: MutationObserverInit
}
export type MutateValue = MutationCallback | MutateOptions | null | undefined | false

const KEY = Symbol('wk-mutate')
interface State {
  value: MutateValue
  observer: MutationObserver
}
const handlerOf = (v: MutateValue) => (!v ? null : typeof v === 'function' ? v : v.handler)

function init(value: MutateValue, m: Partial<Record<string, boolean>>): MutationObserverInit {
  if (value && typeof value === 'object' && value.options) return value.options
  const any = m.attr || m.char || m.child || m.sub
  // No type modifier: watch everything (attributes, text, children, the whole subtree).
  return { attributes: any ? Boolean(m.attr) : true, characterData: any ? Boolean(m.char) : true, childList: any ? Boolean(m.child) : true, subtree: any ? Boolean(m.sub) : true }
}

/**
 * `v-mutate` — MutationObserver as a directive:
 *
 *   <div v-mutate="onChange" />                    everything (attributes, text, children, subtree)
 *   <div v-mutate.child="onChildren" />            only direct children added/removed
 *   <div v-mutate.attr.sub="onAttrs" />            attributes anywhere in the subtree
 *   <div v-mutate.once.immediate="measure" />      call now, then on the first change only
 *   <div v-mutate="{ handler, options: { attributeFilter: ['class'] } }" />
 *
 * Modifiers: `attr`, `char`, `child`, `sub`, `once`, `immediate` (call once on mount with no records).
 * An inline handler is swapped without re-creating the observer.
 */
export const vMutate: Directive<HTMLElement, MutateValue> = {
  mounted(el, binding) {
    if (!handlerOf(binding.value) || typeof MutationObserver === 'undefined') return
    const state = { value: binding.value } as State
    const once = Boolean(binding.modifiers.once)
    state.observer = new MutationObserver((records, observer) => {
      handlerOf(state.value)?.(records, observer)
      if (once) {
        observer.disconnect()
        setState(el, KEY, undefined)
      }
    })
    state.observer.observe(el, init(binding.value, binding.modifiers))
    setState(el, KEY, state)
    if (binding.modifiers.immediate) handlerOf(binding.value)?.([], state.observer)
  },
  updated(el, binding) {
    const state = stateOf<State>(el, KEY)
    if (state && handlerOf(binding.value)) state.value = binding.value
    else if (state) {
      state.observer.disconnect()
      setState(el, KEY, undefined)
    }
  },
  unmounted(el) {
    stateOf<State>(el, KEY)?.observer.disconnect()
    setState(el, KEY, undefined)
  },
}
