import { resolveGlass, type GlassPreference, type GlassTint } from '@wavekit/core'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useWaveKit, WaveKitContext } from '../context.tsx'

/**
 * `true` inside a glass surface. Glass refracts only what is behind its own backdrop root, so glass
 * inside glass shows the panel, not the page (and stacks two washes): content of a glass surface
 * therefore does not follow the site-wide switch. An explicit `glass` prop still wins.
 * (The counterpart of Vue's `GLASS_SURFACE_KEY`.)
 */
export const GlassSurfaceContext = createContext(false)
GlassSurfaceContext.displayName = 'WaveKitGlassSurface'

export interface UseGlassOptions {
  /**
   * A floating layer of its own (menu, dialog): it sits above the surface it was opened from, so it
   * follows the site-wide switch even when declared inside a glass surface.
   */
  layer?: boolean
}

/**
 * A component's resolved Liquid Glass tint (`'light'` adaptive, `'dark'`), or `null` when it is not
 * glass. Precedence: the component's own `glass` prop → (not inside another glass surface) the
 * nearest provider's `glass` (`WThemeProvider glass`, `WaveKitProvider glass`).
 */
export function useGlass(local: GlassPreference | undefined, options: UseGlassOptions = {}): GlassTint | null {
  const config = useWaveKit()
  const inSurface = useContext(GlassSurfaceContext)
  if (local !== undefined) return resolveGlass(local, undefined)
  return inSurface && !options.layer ? null : resolveGlass(undefined, config.glass)
}

/** Marks its children as sitting on (or off) a glass surface; see `GlassSurfaceContext`. */
export function GlassSurface({ on, children }: { on: boolean; children?: ReactNode }) {
  return <GlassSurfaceContext.Provider value={on}>{children}</GlassSurfaceContext.Provider>
}

/**
 * A container's `glass` prop as a scope for the components it renders or slots (WRadioGroup's
 * radios): it stands in for the provider's `glass` below it, as `<WThemeProvider glass>` does, so
 * their own props and the no-glass-inside-glass rule still apply. `undefined` leaves the provider's
 * setting in place. (The counterpart of Vue's `provideGlassScope`.)
 */
export function GlassScope({ glass, children }: { glass: GlassPreference | undefined; children?: ReactNode }) {
  const parent = useWaveKit()
  const value = useMemo(() => (glass === undefined ? parent : { ...parent, glass }), [parent, glass])
  return <WaveKitContext.Provider value={value}>{children}</WaveKitContext.Provider>
}
