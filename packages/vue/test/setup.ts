import { afterEach, beforeEach } from 'vitest'
import { clearGlassMapCache } from '../src/components/WGlass/cache.ts'

// jsdom polyfills only apply to DOM environments; `// @vitest-environment node` files (the DOM-less
// SSR audit) must run without them.
if (typeof window !== 'undefined') await import('../../../test/support/jsdom.ts')

/*
 * Vue warnings fail the test that produced them: a missing required prop, an unknown injection or
 * an invalid prop value is a contract bug, and it used to scroll by silently in stderr. A test that
 * provokes a warning on purpose declares it with `allowVueWarnings(/pattern/)` from `./helpers.ts`.
 */
// WGlass caches displacement maps by size and shape at module level (a real app wants that); tests
// start from an empty cache so no test sees maps that an earlier one built.
beforeEach(() => clearGlassMapCache())

const vueWarnings: string[] = []
const originalWarn = console.warn
beforeEach(() => {
  vueWarnings.length = 0
  ;(globalThis as { __wkAllowedVueWarnings?: RegExp[] }).__wkAllowedVueWarnings = []
  console.warn = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : ''
    if (first.startsWith('[Vue warn]')) {
      const allowed = (globalThis as { __wkAllowedVueWarnings?: RegExp[] }).__wkAllowedVueWarnings ?? []
      if (!allowed.some((re) => re.test(first))) vueWarnings.push(first)
    }
    originalWarn.apply(console, args)
  }
})
afterEach(() => {
  console.warn = originalWarn
  if (vueWarnings.length) throw new Error(`Unexpected Vue warning(s):\n${[...new Set(vueWarnings)].join('\n')}`)
})
