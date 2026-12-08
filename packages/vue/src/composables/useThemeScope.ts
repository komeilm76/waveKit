import { themeScope, type ThemeScope } from '@wavekit/core'
import { computed, type ComputedRef } from 'vue'
import { useWaveKit } from '../context.ts'
import { useColorMode } from './useColorMode.ts'
import { useReducedMotion } from './useReducedMotion.ts'

export type { ThemeScope } from '@wavekit/core'

/**
 * Attributes that re-create the current theme scope on an element *outside* the provider's
 * DOM subtree. Every teleported surface (dialog, popover, menu, tooltip, snackbar) binds these
 * on its root, otherwise a dialog opened inside a dark / branded section would render with the
 * page's default theme.
 */
export function useThemeScope(): ComputedRef<ThemeScope> {
  const config = useWaveKit()
  const mode = useColorMode(() => config.theme)
  const reduced = useReducedMotion(config)
  return computed(() => themeScope(config, mode.value, reduced.value))
}
