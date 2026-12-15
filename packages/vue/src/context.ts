import { inject, reactive, type InjectionKey } from 'vue'
import { defaultConfig, type WaveKitConfig } from '@wavekit/core'

// The config shape and its resolution rules are framework-neutral (shared with React/Angular).
export { defaultConfig, resolveGlass, type GlassClarity, type GlassPreference, type GlassTint, type ReducedMotionPolicy, type ThemeMode, type WaveKitConfig } from '@wavekit/core'

export const WAVEKIT_KEY: InjectionKey<WaveKitConfig> = Symbol('wavekit')

const fallback = reactive<WaveKitConfig>({ ...defaultConfig })

/** Read the nearest WaveKit configuration (works even without the plugin installed). */
export function useWaveKit(): WaveKitConfig {
  return inject(WAVEKIT_KEY, fallback)
}

/**
 * WThemeProvider root element → its resolved config. Directives cannot `inject`, and their
 * `binding.instance` is the component whose *template* holds the element, which for slot content is
 * an ancestor of the provider. Walking the DOM to the nearest registered root finds the provider
 * that actually wraps the element (see `directives/env.ts`).
 */
export const providerRoots = new WeakMap<Element, WaveKitConfig>()

/** The config for a directive's element: nearest provider in the DOM → the owner's injection → app → defaults. */
export function configFor(el: Element, instance?: unknown): WaveKitConfig {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const c = providerRoots.get(n)
    if (c) return c
  }
  const owner = instance as { $?: { provides?: Record<symbol, unknown> }; $wavekit?: WaveKitConfig } | null | undefined
  const provided = owner?.$?.provides?.[WAVEKIT_KEY as symbol] as WaveKitConfig | undefined
  return provided ?? owner?.$wavekit ?? fallback
}
