import { initialBarScrollState, nextBarScrollState, type BarScrollOptions, type BarScrollState } from '@wavekit/core'
import { onBeforeUnmount, onMounted, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'

export type ScrollTarget = Window | HTMLElement | string | null | undefined

function resolve(target: ScrollTarget): Window | HTMLElement | null {
  if (typeof window === 'undefined') return null
  if (!target) return window
  if (typeof target === 'string') return document.querySelector<HTMLElement>(target)
  return target
}

/**
 * Reactive bar state (hidden / elevated / collapse progress) for a scroll container.
 * Scroll events are coalesced into one update per animation frame.
 */
export function useScrollBehavior(target: MaybeRefOrGetter<ScrollTarget> = undefined, options: BarScrollOptions = {}) {
  const state = shallowRef<BarScrollState>(initialBarScrollState())
  let el: Window | HTMLElement | null = null
  let frame = 0
  const read = () => (el === window ? window.scrollY : (el as HTMLElement | null)?.scrollTop ?? 0)
  const onScroll = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      state.value = nextBarScrollState(state.value, read(), options)
    })
  }
  onMounted(() => {
    el = resolve(toValue(target))
    if (!el) return
    state.value = nextBarScrollState(initialBarScrollState(read()), read(), options)
    el.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    el?.removeEventListener('scroll', onScroll)
    if (frame) cancelAnimationFrame(frame)
  })
  return state
}
