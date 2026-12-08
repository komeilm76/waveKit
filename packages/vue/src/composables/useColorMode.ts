import { computed, type ComputedRef, type MaybeRefOrGetter, toValue } from 'vue'
import { resolveColorMode, type ColorMode } from '@wavekit/core'
import type { ThemeMode } from '../context.ts'
import { useMediaQuery } from './useMediaQuery.ts'

/** Resolve `auto` to the concrete OS colour mode. */
export function useColorMode(mode: MaybeRefOrGetter<ThemeMode>): ComputedRef<ColorMode> {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  return computed(() => resolveColorMode(toValue(mode), prefersDark.value))
}
