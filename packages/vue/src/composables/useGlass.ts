import { resolveGlass, type GlassPreference, type GlassTint } from '@wavekit/core'
import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue'
import { WAVEKIT_KEY, useWaveKit } from '../context.ts'

/**
 * Set by every glass surface for its content: `true` while the surface is glass. Glass refracts only
 * what is behind its own backdrop root, so glass inside glass shows the panel, not the page (and
 * stacks two washes): content of a glass surface therefore does not follow the site-wide switch.
 * An explicit `glass` prop still wins.
 */
export const GLASS_SURFACE_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('wk-glass-surface')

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
 * nearest provider's `glass` (`WThemeProvider glass`, `createWaveKit({ glass })`).
 */
export function useGlass(local: () => GlassPreference | undefined, options: UseGlassOptions = {}): ComputedRef<GlassTint | null> {
  const config = useWaveKit()
  const inSurface = options.layer ? null : inject(GLASS_SURFACE_KEY, null)
  return computed(() => {
    const own = local()
    if (own !== undefined) return resolveGlass(own, undefined)
    return inSurface?.value ? null : resolveGlass(undefined, config.glass)
  })
}

/** Mark this component's content as sitting on (or off) a glass surface; see `GLASS_SURFACE_KEY`. */
export function provideGlassSurface(on: () => boolean): void {
  provide(GLASS_SURFACE_KEY, computed(on))
}

/**
 * A container's `glass` prop as a scope for the components it renders or slots (WButtonGroup's
 * buttons, WSplitButton's buttons and menu): it stands in for the provider's `glass` below it, as
 * `<WThemeProvider glass>` does, so their own props and the no-glass-inside-glass rule still apply.
 * `undefined` leaves the provider's setting in place. The rest of the config is read through.
 */
export function provideGlassScope(local: () => GlassPreference | undefined): void {
  const parent = useWaveKit()
  provide(
    WAVEKIT_KEY,
    new Proxy(parent, {
      // Read through the reactive parent itself (not with this proxy as receiver), so it tracks as usual.
      get: (target, key) => (key === 'glass' && local() !== undefined ? local() : Reflect.get(target, key)),
    }),
  )
}
