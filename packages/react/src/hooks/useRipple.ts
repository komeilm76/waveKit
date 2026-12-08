import { attachRipple, type RippleOptions } from '@wavekit/core'
import { useCallback, useRef, type RefCallback } from 'react'
import { useWaveKit } from '../context.tsx'

export interface UseRippleOptions extends Omit<RippleOptions, 'disabled' | 'centered'> {
  disabled?: boolean
  centered?: boolean
}

/**
 * WaveKit's touch-aware ripple. Returns a stable callback ref: `<button ref={useRipple()}>`.
 * Options are read live, so toggling `disabled` doesn't re-attach listeners.
 */
export function useRipple(options: UseRippleOptions = {}): RefCallback<HTMLElement> {
  const config = useWaveKit()
  const latest = useRef({ options, enabled: config.ripple })
  latest.current = { options, enabled: config.ripple }
  return useCallback((el: HTMLElement | null) => {
    if (!el) return
    const { disabled: _d, centered: _c, ...rest } = latest.current.options
    return attachRipple(el, {
      ...rest,
      disabled: () => !latest.current.enabled || Boolean(latest.current.options.disabled),
      centered: () => Boolean(latest.current.options.centered),
    })
  }, [])
}
