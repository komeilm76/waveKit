import { resolveDynamicComponent, type Component } from 'vue'

/** A router location: a path, or a route object (`{ name: 'inbox', params: { … } }`). */
export type RouteTarget = string | Record<string, unknown>

/**
 * The app's router link component — `NuxtLink`, else `RouterLink` — if one is registered, or
 * `null` (then a string `to` falls back to a plain `<a href>`). Resolved without "failed to
 * resolve component" warnings; call it during `setup`.
 */
export function resolveRouterLink(): Component | null {
  for (const name of ['NuxtLink', 'RouterLink']) {
    const c = resolveDynamicComponent(name)
    if (typeof c !== 'string') return c as Component
  }
  return null
}
