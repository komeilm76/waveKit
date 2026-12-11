import { settleImage, type ImageStatus } from '@wavekit/core'
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

/**
 * Tracks an `<img>` element's status from its `load`/`error` events, plus the case events cannot
 * report: the image finished before Vue attached its listeners (SSR hydration, cache). That is
 * checked on mount and after every source change.
 *
 * `settledOnMount` is true when the image was already there when the component mounted: it has
 * been on screen since the server render, so it must not fade in again.
 */
export function useImageStatus(img: Ref<HTMLImageElement | null | undefined>, source: () => unknown) {
  const status = ref<ImageStatus>(source() ? 'loading' : 'idle')
  const settledOnMount = ref(false)
  let cancel = () => {}
  const settle = (onMount = false) => {
    cancel()
    if (!img.value || status.value !== 'loading') return
    cancel = settleImage(img.value, (s) => {
      if (status.value !== 'loading') return
      status.value = s
      if (onMount && s === 'loaded') settledOnMount.value = true
    })
  }
  onMounted(() => settle(true))
  onBeforeUnmount(() => cancel())
  watch(source, (value) => {
    cancel()
    settledOnMount.value = false
    status.value = value ? 'loading' : 'idle'
    if (value) nextTick(() => settle())
  })
  return {
    status,
    settledOnMount,
    onLoad: () => {
      if (status.value === 'loading') status.value = 'loaded'
    },
    onError: () => {
      if (status.value === 'loading') status.value = 'error'
    },
  }
}
