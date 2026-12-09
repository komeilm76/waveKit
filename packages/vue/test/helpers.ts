import { breakpoints } from '@wavekit/core'

export const setMedia = (query: string, matches: boolean) =>
  (window as unknown as { __setMedia: (q: string, m: boolean) => void }).__setMedia(query, matches)

/** Simulates a viewport by toggling the min-width breakpoint queries. */
export function setViewport(width: number) {
  for (const bp of [breakpoints.medium, breakpoints.expanded, breakpoints.large, breakpoints.xlarge]) {
    setMedia(`(min-width: ${bp}px)`, width >= bp)
  }
}

export function pointer(type: string, init: PointerEventInit = {}) {
  return new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', ...init })
}

/** Declares Vue warnings this test provokes on purpose (all other Vue warnings fail the test — see setup.ts). */
export function allowVueWarnings(...patterns: RegExp[]): void {
  const g = globalThis as { __wkAllowedVueWarnings?: RegExp[] }
  ;(g.__wkAllowedVueWarnings ??= []).push(...patterns)
}
