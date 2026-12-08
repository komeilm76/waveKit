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

/**
 * Lets chained transition steps run (rAF → state → layout effect → timer → state …).
 * React 19 only flushes updates queued inside an `act()` scope when the scope ends, so one long
 * `act(sleep(100))` never progresses past the first step; several short scopes do.
 */
export async function flushTransitions(steps = 8, ms = 20) {
  const { act } = await import('@testing-library/react')
  for (let i = 0; i < steps; i++) await act(() => new Promise((r) => setTimeout(r, ms)))
}

/** The fake-timer version of `flushTransitions`. */
export async function advanceInSteps(totalMs: number, stepMs = 20) {
  const { act } = await import('@testing-library/react')
  const { vi } = await import('vitest')
  for (let t = 0; t < totalMs; t += stepMs) await act(async () => void vi.advanceTimersByTime(stepMs))
}
