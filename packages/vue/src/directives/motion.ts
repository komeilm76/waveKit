import { createMotionBinding, type MotionBinding, type MotionOptions } from '@wavekit/core'
import type { Directive } from 'vue'
import type { WaveKitConfig } from '../context.ts'
import { motionEnvFrom } from '../motion/env.ts'
import { exitRegistry } from '../motion/presence.ts'

const KEY = Symbol('wk-motion')
type Host = HTMLElement & { [KEY]?: { binding: MotionBinding; json: string } }

/**
 * `v-motion` — the directive form of WMotion for plain elements:
 *
 *   <button v-motion="{ hover: { scale: 1.04 }, press: { scale: 0.96 } }">Buy</button>
 *   <section v-motion="{ initial: { opacity: 0, y: 32 }, inView: { opacity: 1, y: 0 } }" />
 *
 * Exits work inside `<WPresence>`. (Shared layouts / FLIP need the component.)
 */
export const vMotion: Directive<Host, MotionOptions> = {
  mounted(el, binding) {
    const config = (binding.instance as { $wavekit?: Partial<WaveKitConfig> } | null)?.$wavekit
    const b = createMotionBinding(el, binding.value ?? {}, motionEnvFrom(config))
    el[KEY] = { binding: b, json: JSON.stringify(binding.value ?? {}) }
    exitRegistry.set(el, () => b.exit())
  },
  updated(el, binding) {
    const state = el[KEY]
    if (!state) return
    const json = JSON.stringify(binding.value ?? {})
    if (json === state.json) return
    state.json = json
    state.binding.update(binding.value ?? {})
  },
  unmounted(el) {
    el[KEY]?.binding.destroy()
    delete el[KEY]
  },
}
