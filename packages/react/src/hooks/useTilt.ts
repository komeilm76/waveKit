import { attachTilt, type TiltOptions } from '@wavekit/core'
import { useCallback, useEffect, useRef, useState, type RefCallback } from 'react'
import { useReducedMotion } from './useReducedMotion.ts'

/**
 * Spring-driven 3D tilt on hover. Disabled automatically under reduced motion. Returns a callback ref.
 * Re-attaches when the numeric options change (the spring config is read at attach time).
 */
export function useTilt(enabled: boolean, options: Omit<TiltOptions, 'disabled'> = {}): RefCallback<HTMLElement> {
  const reduced = useReducedMotion()
  const [el, setEl] = useState<HTMLElement | null>(null)
  const opts = useRef(options)
  opts.current = options
  useEffect(() => {
    if (!el || !enabled || reduced) return
    return attachTilt(el, opts.current)
  }, [el, enabled, reduced, options.max, options.perspective, options.scale, options.pressScale])
  return useCallback((node: HTMLElement | null) => setEl(node), [])
}
