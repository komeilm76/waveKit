import { resolveReducedMotion, type MotionControllerOptions } from '@wavekit/core'
import { configFor } from '../context.ts'

/**
 * Motion scheme + reduced-motion policy for a directive's element, read lazily (at animation time)
 * from the nearest WThemeProvider — so `<WThemeProvider reduced-motion="always">` reaches `v-motion`,
 * even when the element sits in the template of a component above the provider.
 */
export function motionEnvFor(el: Element, instance: unknown): MotionControllerOptions {
  return {
    scheme: () => configFor(el, instance).motion,
    reducedMotion: () => resolveReducedMotion(configFor(el, instance).reducedMotion, typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
  }
}

/** Per-element state stored under a symbol, so several directives can share an element. */
export function stateOf<T>(el: Element, key: symbol): T | undefined {
  return (el as unknown as Record<symbol, T | undefined>)[key]
}
export function setState<T>(el: Element, key: symbol, value: T | undefined): void {
  const host = el as unknown as Record<symbol, T | undefined>
  if (value === undefined) delete host[key]
  else host[key] = value
}
