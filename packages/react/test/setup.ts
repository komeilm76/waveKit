import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { clearGlassMapCache } from '../src/components/WGlass/cache.ts'

// SSR tests run in the node environment (`// @vitest-environment node`) and must see no DOM at all.
if (typeof window !== 'undefined') await import('../../../test/support/jsdom.ts')

// React 19 `act()` support in a non-Jest environment.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => cleanup())
// WGlass caches displacement maps at module level; each test starts from an empty cache.
beforeEach(() => clearGlassMapCache())
