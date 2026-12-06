import { attachTilt, type TiltOptions } from '@wavekit/core'
import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useReducedMotion } from './useReducedMotion.ts'

/** Spring-driven 3D tilt on hover. Disabled automatically under reduced motion. */
export function useTilt(
  target: Ref<HTMLElement | null | undefined>,
  enabled: MaybeRefOrGetter<boolean>,
  options: Omit<TiltOptions, 'disabled'> = {},
): void {
  const reduced = useReducedMotion()
  let detach: (() => void) | null = null
  const sync = () => {
    detach?.()
    detach = null
    const el = target.value
    if (el && toValue(enabled) && !reduced.value) detach = attachTilt(el, options)
  }
  onMounted(() => {
    sync()
    watch([target, () => toValue(enabled), reduced], sync)
  })
  onBeforeUnmount(() => detach?.())
}
