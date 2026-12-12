import { defaultConfig, type WaveKitConfig } from '@wavekit/core'
import { createContext, useContext, useMemo, type ReactNode } from 'react'

export type { GlassPreference, GlassTint, ReducedMotionPolicy, ThemeMode, WaveKitConfig } from '@wavekit/core'

export const WaveKitContext = createContext<WaveKitConfig>(defaultConfig)
WaveKitContext.displayName = 'WaveKit'

/** Read the nearest WaveKit configuration (defaults apply without a provider). */
export function useWaveKit(): WaveKitConfig {
  return useContext(WaveKitContext)
}

export interface WaveKitProviderProps extends Partial<WaveKitConfig> {
  children?: ReactNode
}

/**
 * App-level configuration without a DOM element, the counterpart of Vue's `createWaveKit()`
 * plugin. Use `WThemeProvider` when you also want the theme applied to a wrapper element.
 */
export function WaveKitProvider({ children, theme, motion, reducedMotion, ripple, seeds, roundness, fonts, glass }: WaveKitProviderProps) {
  const parent = useWaveKit()
  const value = useMemo<WaveKitConfig>(
    () => ({
      theme: theme ?? parent.theme,
      motion: motion ?? parent.motion,
      reducedMotion: reducedMotion ?? parent.reducedMotion,
      ripple: ripple ?? parent.ripple,
      seeds: seeds ?? parent.seeds,
      roundness: roundness ?? parent.roundness,
      fonts: fonts ?? parent.fonts,
      // Site-wide Liquid Glass: `glass` on every glass-capable component that does not set its own.
      glass: glass ?? parent.glass,
    }),
    [parent, theme, motion, reducedMotion, ripple, seeds, roundness, fonts, glass],
  )
  return <WaveKitContext.Provider value={value}>{children}</WaveKitContext.Provider>
}
