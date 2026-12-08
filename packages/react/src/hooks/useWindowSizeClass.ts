import { breakpoints, windowSizeClass, type WindowSizeClass } from '@wavekit/core'
import { useMediaQuery } from './useMediaQuery.ts'

/**
 * Material 3 window size class (compact / medium / expanded / large / xlarge), driven by
 * media queries (no resize listeners, no layout reads).
 */
export function useWindowSizeClass(): WindowSizeClass {
  const medium = useMediaQuery(`(min-width: ${breakpoints.medium}px)`)
  const expanded = useMediaQuery(`(min-width: ${breakpoints.expanded}px)`)
  const large = useMediaQuery(`(min-width: ${breakpoints.large}px)`)
  const xlarge = useMediaQuery(`(min-width: ${breakpoints.xlarge}px)`)
  return windowSizeClass(
    xlarge ? breakpoints.xlarge : large ? breakpoints.large : expanded ? breakpoints.expanded : medium ? breakpoints.medium : 0,
  )
}
