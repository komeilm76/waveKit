import { breakpoints, windowSizeClass, type WindowSizeClass } from '@wavekit/core'
import { computed, type ComputedRef } from 'vue'
import { useClientSettled } from './useClientTeleport.ts'
import { useMediaQuery } from './useMediaQuery.ts'

/**
 * Material 3 window size class (compact / medium / expanded / large / xlarge), driven by
 * media queries (no resize listeners, no layout reads).
 *
 * SSR: the server cannot know the window, so it renders `compact`; while a component hydrates it
 * also reports `compact` (matching the server markup) and switches to the real class right after
 * mount. Plain client mounts get the real class from the first render.
 */
export function useWindowSizeClass(): ComputedRef<WindowSizeClass> {
  const medium = useMediaQuery(`(min-width: ${breakpoints.medium}px)`)
  const expanded = useMediaQuery(`(min-width: ${breakpoints.expanded}px)`)
  const large = useMediaQuery(`(min-width: ${breakpoints.large}px)`)
  const xlarge = useMediaQuery(`(min-width: ${breakpoints.xlarge}px)`)
  const settled = useClientSettled()
  return computed(() =>
    !settled.value ? 'compact' : windowSizeClass(xlarge.value ? breakpoints.xlarge : large.value ? breakpoints.large : expanded.value ? breakpoints.expanded : medium.value ? breakpoints.medium : 0),
  )
}
