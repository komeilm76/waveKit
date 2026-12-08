import type { App, Plugin } from 'vue'
import { reactive } from 'vue'
import { defaultConfig, WAVEKIT_KEY, type WaveKitConfig } from './context.ts'
import { vMotion } from './directives/motion.ts'
import { vReveal } from './directives/reveal.ts'
import { vRipple } from './directives/ripple.ts'

export interface WaveKitOptions extends Partial<WaveKitConfig> {
  /** Register `v-ripple`, `v-motion` and `v-reveal` globally (default true). */
  directives?: boolean
  /** Components to register globally, e.g. `{ WButton }`. Prefer local imports for tree-shaking. */
  components?: Record<string, object>
}

/**
 * Creates the WaveKit Vue plugin.
 *
 * ```ts
 * app.use(createWaveKit({ theme: 'auto', motion: 'expressive' }))
 * ```
 * The returned plugin exposes `config` — a reactive object you can mutate at runtime
 * (e.g. a theme toggle) and every component updates.
 */
export function createWaveKit(options: WaveKitOptions = {}): Plugin & { config: WaveKitConfig } {
  const { directives = true, components = {}, ...rest } = options
  const config = reactive<WaveKitConfig>({ ...defaultConfig, ...rest })
  return {
    config,
    install(app: App) {
      app.provide(WAVEKIT_KEY, config)
      app.config.globalProperties.$wavekit = config
      if (directives) {
        app.directive('ripple', vRipple)
        app.directive('motion', vMotion)
        app.directive('reveal', vReveal)
      }
      for (const [name, component] of Object.entries(components)) app.component(name, component)
    },
  }
}

declare module 'vue' {
  interface ComponentCustomProperties {
    $wavekit: WaveKitConfig
  }
}
