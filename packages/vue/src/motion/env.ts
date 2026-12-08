import type { MotionControllerOptions } from '@wavekit/core'
import { useWaveKit, type WaveKitConfig } from '../context.ts'
import { useReducedMotion } from '../composables/useReducedMotion.ts'

/** Motion scheme + reduced-motion policy of the nearest provider, as plain getters for core. */
export function useMotionEnv(): MotionControllerOptions {
  const config = useWaveKit()
  const reduced = useReducedMotion(config)
  return { scheme: () => config.motion, reducedMotion: () => reduced.value }
}

/** Same, outside a setup context (directives): reads `$wavekit` and the media query directly. */
export function motionEnvFrom(config: Partial<WaveKitConfig> | undefined): MotionControllerOptions {
  return {
    scheme: () => config?.motion ?? 'expressive',
    reducedMotion: () => {
      const policy = config?.reducedMotion ?? 'user'
      if (policy !== 'user') return policy === 'always'
      return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    },
  }
}
