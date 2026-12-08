import { resolveReducedMotion } from '@wavekit/core'
import { computed, type ComputedRef } from 'vue'
import { useWaveKit, type WaveKitConfig } from '../context.ts'
import { useMediaQuery } from './useMediaQuery.ts'

/**
 * Whether motion should be reduced, combining the OS preference with the app policy.
 * Components use this to swap movement for cross-fades — never to remove feedback entirely.
 * Pass `config` to evaluate a specific configuration (e.g. the one a provider is creating).
 */
export function useReducedMotion(config: WaveKitConfig = useWaveKit()): ComputedRef<boolean> {
  const os = useMediaQuery('(prefers-reduced-motion: reduce)')
  return computed(() => resolveReducedMotion(config.reducedMotion, os.value))
}
