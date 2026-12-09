import type { App, Directive, Plugin } from 'vue'
import { reactive } from 'vue'
import { defaultConfig, WAVEKIT_KEY, type WaveKitConfig } from './context.ts'
import { directives as allDirectives, type WaveKitDirectiveName } from './directives/index.ts'
import type { vClickOutside } from './directives/click-outside.ts'
import type { vDrag } from './directives/drag.ts'
import type { vIntersect } from './directives/intersect.ts'
import type { vMotion } from './directives/motion.ts'
import type { vMutate } from './directives/mutate.ts'
import type { vResize } from './directives/resize.ts'
import type { vReveal } from './directives/reveal.ts'
import type { vRipple } from './directives/ripple.ts'
import type { vScroll } from './directives/scroll.ts'
import type { vTooltip } from './directives/tooltip.ts'
import type { vTouch } from './directives/touch.ts'
import type { vTouchHold } from './directives/touch-hold.ts'

export interface WaveKitOptions extends Partial<WaveKitConfig> {
  /**
   * Register the WaveKit directives globally (default true): `v-ripple`, `v-motion`, `v-reveal`,
   * `v-click-outside`, `v-intersect`, `v-mutate`, `v-resize`, `v-scroll`, `v-tooltip`, `v-touch`,
   * `v-touch-hold`, `v-drag`. Pass a list to register only some (e.g. `['ripple', 'tooltip']`), or
   * `false` and import them locally (`import { vTooltip } from '@wavekit/vue'`).
   */
  directives?: boolean | WaveKitDirectiveName[]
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
      const names = directives === true ? (Object.keys(allDirectives) as WaveKitDirectiveName[]) : directives || []
      for (const name of names) app.directive(name, allDirectives[name] as Directive)
      for (const [name, component] of Object.entries(components)) app.component(name, component)
    },
  }
}

declare module 'vue' {
  interface ComponentCustomProperties {
    $wavekit: WaveKitConfig
  }
  /** Template type-checking for the globally registered directives. */
  interface GlobalDirectives {
    vRipple: typeof vRipple
    vMotion: typeof vMotion
    vReveal: typeof vReveal
    vClickOutside: typeof vClickOutside
    vIntersect: typeof vIntersect
    vMutate: typeof vMutate
    vResize: typeof vResize
    vScroll: typeof vScroll
    vTooltip: typeof vTooltip
    vTouch: typeof vTouch
    vTouchHold: typeof vTouchHold
    vDrag: typeof vDrag
  }
}
