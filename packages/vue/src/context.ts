import { inject, reactive, type InjectionKey } from 'vue'
import { defaultConfig, type WaveKitConfig } from '@wavekit/core'

// The config shape and its resolution rules are framework-neutral (shared with React/Angular).
export { defaultConfig, type ReducedMotionPolicy, type ThemeMode, type WaveKitConfig } from '@wavekit/core'

export const WAVEKIT_KEY: InjectionKey<WaveKitConfig> = Symbol('wavekit')

const fallback = reactive<WaveKitConfig>({ ...defaultConfig })

/** Read the nearest WaveKit configuration (works even without the plugin installed). */
export function useWaveKit(): WaveKitConfig {
  return inject(WAVEKIT_KEY, fallback)
}
