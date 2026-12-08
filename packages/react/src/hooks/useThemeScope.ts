import { themeScope, type ThemeScope } from '@wavekit/core'
import { useMemo } from 'react'
import { useWaveKit } from '../context.tsx'
import { useColorMode } from './useColorMode.ts'
import { useReducedMotion } from './useReducedMotion.ts'

export type { ThemeScope } from '@wavekit/core'

/**
 * Attributes and style that re-create the current theme on an element rendered *outside* the
 * provider's DOM subtree. Every portalled surface (dialog, tooltip, menu…) spreads these on its root.
 */
export function useThemeScope(): ThemeScope {
  const config = useWaveKit()
  const mode = useColorMode()
  const reduced = useReducedMotion()
  return useMemo(() => themeScope(config, mode, reduced), [config, mode, reduced])
}
