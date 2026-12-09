import type { MotionControllerOptions } from '@wavekit/core'
import { useWaveKit } from '../context.ts'
import { useReducedMotion } from '../composables/useReducedMotion.ts'

/** Motion scheme + reduced-motion policy of the nearest provider, as plain getters for core. */
export function useMotionEnv(): MotionControllerOptions {
  const config = useWaveKit()
  const reduced = useReducedMotion(config)
  return { scheme: () => config.motion, reducedMotion: () => reduced.value }
}
