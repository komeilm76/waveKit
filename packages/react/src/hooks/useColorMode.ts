import { resolveColorMode, type ColorMode, type ThemeMode } from '@wavekit/core'
import { useWaveKit } from '../context.tsx'
import { useMediaQuery } from './useMediaQuery.ts'

/** Resolve `auto` (default: the nearest provider's theme) to the concrete OS colour mode. */
export function useColorMode(mode?: ThemeMode): ColorMode {
  const config = useWaveKit()
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  return resolveColorMode(mode ?? config.theme, prefersDark)
}
