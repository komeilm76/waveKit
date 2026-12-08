import { resolveReducedMotion, type WaveKitConfig } from '@wavekit/core'
import { useWaveKit } from '../context.tsx'
import { useMediaQuery } from './useMediaQuery.ts'

/**
 * Whether motion should be reduced, combining the OS preference with the app policy.
 * Components use this to swap movement for cross-fades, never to remove feedback entirely.
 */
export function useReducedMotion(config?: Pick<WaveKitConfig, 'reducedMotion'>): boolean {
  const nearest = useWaveKit()
  const os = useMediaQuery('(prefers-reduced-motion: reduce)')
  return resolveReducedMotion((config ?? nearest).reducedMotion, os)
}
