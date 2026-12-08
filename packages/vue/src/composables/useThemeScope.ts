import { colorCssVars, fontCssVars, shapeCssVars } from '@wavekit/core'
import { computed, type ComputedRef } from 'vue'
import { useWaveKit } from '../context.ts'
import { useColorMode } from './useColorMode.ts'
import { useReducedMotion } from './useReducedMotion.ts'

export interface ThemeScope {
  attrs: {
    'data-wk-theme'?: string
    'data-wk-motion': string
    'data-wk-reduced-motion'?: string
  }
  style: Record<string, string> | undefined
}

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
  return computed(() => ({
    attrs: {
      // `auto` without seeds can stay implicit (the media query in tokens.css handles it).
      'data-wk-theme': config.theme === 'auto' && !config.seeds ? undefined : mode.value,
      'data-wk-motion': config.motion,
      'data-wk-reduced-motion': reduced.value ? 'true' : undefined,
    },
    style:
      config.seeds || config.roundness !== undefined || config.fonts
        ? {
            ...(config.seeds ? colorCssVars(config.seeds, mode.value) : {}),
            ...(config.roundness !== undefined ? shapeCssVars(config.roundness) : {}),
            ...fontCssVars(config.fonts),
          }
        : undefined,
  }))
}
