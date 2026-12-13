import { createGlassTouch, type GlassTouch, type GlassTouchOptions } from '@wavekit/core'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

/**
 * Interactive glass for a surface (as Vue's useGlassTouch): the pointer handlers to spread on it.
 * The handlers write `data-glass-hover` / `data-glass-press` and `--_gx` / `--_gy` / `--_swell` on
 * the element straight away (no re-render). `swell` and `skip` are fixed at the first render;
 * `enabled` may change between renders.
 */
export function useGlassTouch(options: GlassTouchOptions = {}) {
  const latest = useRef(options)
  latest.current = options
  const touch = useRef<GlassTouch | null>(null)
  if (!touch.current) {
    // `swell` and `skip` are read once; `enabled` on every event.
    touch.current = createGlassTouch({ ...options, enabled: () => latest.current.enabled?.() ?? true })
  }
  useEffect(() => () => touch.current?.destroy(), [])
  const t = touch.current
  return {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => t.pointerenter(e),
    onPointerMove: (e: PointerEvent<HTMLElement>) => t.pointermove(e),
    onPointerLeave: (e: PointerEvent<HTMLElement>) => t.pointerleave(e),
    onPointerDown: (e: PointerEvent<HTMLElement>) => t.pointerdown(e),
  }
}

/**
 * A glass control's error wobble (as Vue's): `true` for one wobble of `ms` when `error` turns on
 * while `allow` holds, never for an error the control mounts with; an error cleared mid-wobble stops it.
 */
export function useGlassWobble(error: boolean, allow: boolean, ms = 520): boolean {
  const [wobble, setWobble] = useState(false)
  const was = useRef(error)
  const allowNow = useRef(allow)
  allowNow.current = allow
  useEffect(() => {
    const before = was.current
    was.current = error
    if (!error) return setWobble(false)
    if (before || !allowNow.current) return
    setWobble(true)
    const timer = setTimeout(() => setWobble(false), ms)
    return () => clearTimeout(timer)
  }, [error, ms])
  return wobble
}
