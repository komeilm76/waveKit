import { useEffect, useLayoutEffect, useState } from 'react'

export const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined'

/** `useLayoutEffect` in the browser, `useEffect` on the server (no SSR warning). */
export const useIsoLayoutEffect = isBrowser ? useLayoutEffect : useEffect

/** False during SSR and the hydration render, true afterwards (portals, OS-dependent attributes). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

export const nextFrame = (cb: () => void): (() => void) => {
  if (typeof requestAnimationFrame !== 'function') {
    const t = setTimeout(cb, 16)
    return () => clearTimeout(t)
  }
  // Two frames, like Vue: the "from" classes must be painted before switching to "to".
  let inner = 0
  const outer = requestAnimationFrame(() => (inner = requestAnimationFrame(cb)))
  return () => {
    cancelAnimationFrame(outer)
    cancelAnimationFrame(inner)
  }
}

export const isDev = (): boolean => Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV)
