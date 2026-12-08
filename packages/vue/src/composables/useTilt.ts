import { attachTilt, type TiltOptions } from '@wavekit/core'
import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useReducedMotion } from './useReducedMotion.ts'

/**
 * Spring-driven 3D tilt on hover. Disabled automatically under reduced motion.
 * `options` may be reactive (ref/getter): the tilt re-attaches when they change.
 */
export function useTilt(
  target: Ref<HTMLElement | null | undefined>,
  enabled: MaybeRefOrGetter<boolean>,
  options: MaybeRefOrGetter<Omit<TiltOptions, 'disabled'>> = {},
): void {
  const reduced = useReducedMotion()
  let detach: (() => void) | null = null
  const sync = () => {
    detach?.()
    detach = null
    const el = target.value
    if (el && toValue(enabled) && !reduced.value) detach = attachTilt(el, toValue(options))
  }
  onMounted(() => {
    sync()
    watch([target, () => toValue(enabled), reduced, () => JSON.stringify(toValue(options))], sync)
  })
  onBeforeUnmount(() => detach?.())
}
