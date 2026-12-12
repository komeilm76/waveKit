import { resolveGlass, type GlassPreference, type GlassTint } from '@wavekit/core'
import { createContext, useContext, type ReactNode } from 'react'
import { useWaveKit } from '../context.tsx'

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
