import { attachRipple, type RippleOptions } from '@wavekit/core'
import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useWaveKit } from '../context.ts'

/** Attach WaveKit's touch-aware ripple to an element ref. */
export function useRipple(
  target: Ref<HTMLElement | null | undefined>,
  options: { disabled?: MaybeRefOrGetter<boolean>; centered?: MaybeRefOrGetter<boolean> } & Omit<RippleOptions, 'disabled' | 'centered'> = {},
): void {
  const config = useWaveKit()
  let detach: (() => void) | null = null
  const mount = (el: HTMLElement | null | undefined) => {
    detach?.()
    detach = null
    if (!el) return
    detach = attachRipple(el, {
      ...options,
      // Read live: a prop such as WButton's `icon` may change after mount.
      centered: () => Boolean(toValue(options.centered)),
      disabled: () => !config.ripple || Boolean(toValue(options.disabled)),
    })
  }
  onMounted(() => {
    mount(target.value)
    watch(target, mount)
  })
  onBeforeUnmount(() => detach?.())
}
