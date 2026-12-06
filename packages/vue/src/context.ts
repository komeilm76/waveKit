import { inject, reactive, type InjectionKey } from 'vue'
import type { MotionScheme } from '@wavekit/core'

export type ThemeMode = 'light' | 'dark' | 'auto'
export type ReducedMotionPolicy = 'user' | 'always' | 'never'

export interface WaveKitConfig {
  /** Colour mode. `auto` follows the OS. */
  theme: ThemeMode
  /** Spring personality: `expressive` (bouncy, delightful) or `standard` (calm, utilitarian). */
  motion: MotionScheme
  /**
   * `user` follows `prefers-reduced-motion` (default, recommended), `always` forces reduced
   * motion, `never` ignores the OS setting (only for demos — never ship this to users).
   */
  reducedMotion: ReducedMotionPolicy
  /** Global ripple switch. */
  ripple: boolean
}

export const defaultConfig: WaveKitConfig = {
  theme: 'auto',
  motion: 'expressive',
  reducedMotion: 'user',
  ripple: true,
}

export const WAVEKIT_KEY: InjectionKey<WaveKitConfig> = Symbol('wavekit')

const fallback = reactive({ ...defaultConfig })

/** Read the nearest WaveKit configuration (works even without the plugin installed). */
export function useWaveKit(): WaveKitConfig {
  return inject(WAVEKIT_KEY, fallback)
}
