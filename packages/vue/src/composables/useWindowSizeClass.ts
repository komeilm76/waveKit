import { breakpoints, windowSizeClass, type WindowSizeClass } from '@wavekit/core'
import { computed, type ComputedRef } from 'vue'
import { useMediaQuery } from './useMediaQuery.ts'

/**
 * Material 3 window size class (compact / medium / expanded / large / xlarge), driven by
 * media queries (no resize listeners, no layout reads).
 */
export function useWindowSizeClass(): ComputedRef<WindowSizeClass> {
  const medium = useMediaQuery(`(min-width: ${breakpoints.medium}px)`)
  const expanded = useMediaQuery(`(min-width: ${breakpoints.expanded}px)`)
  const large = useMediaQuery(`(min-width: ${breakpoints.large}px)`)
  const xlarge = useMediaQuery(`(min-width: ${breakpoints.xlarge}px)`)
  return computed(() =>
    windowSizeClass(xlarge.value ? breakpoints.xlarge : large.value ? breakpoints.large : expanded.value ? breakpoints.expanded : medium.value ? breakpoints.medium : 0),
  )
}
