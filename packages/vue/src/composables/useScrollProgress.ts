import { scrollProgressOf, viewProgress, type ViewRange } from '@wavekit/core'
import { onBeforeUnmount, onMounted, shallowRef, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * Scroll-linked progress (0 → 1), coalesced to one update per animation frame.
 *
 *  - `useScrollProgress()` — progress of the page (or `container`) scroll.
 *  - `useScrollProgress({ target: el, range: 'cover' })` — progress of an element through the
 *    viewport, with the same ranges as CSS `animation-timeline: view()`.
 *
 * Prefer the CSS utilities (`wk-scroll-*`) when you only need a visual effect: they run on the
 * compositor where supported. Use this when JS needs the number (counters, canvas, audio…).
 */
export function useScrollProgress(
  options: {
    target?: MaybeRefOrGetter<Element | null | undefined>
    container?: MaybeRefOrGetter<HTMLElement | null | undefined>
    range?: ViewRange
  } = {},
): Readonly<Ref<number>> {
  const progress = shallowRef(0)
  let frame = 0
  let scroller: HTMLElement | Window | null = null
  const read = () => {
    frame = 0
    const target = toValue(options.target)
    const container = toValue(options.container)
    if (target) {
      const r = target.getBoundingClientRect()
      const cr = container?.getBoundingClientRect()
      const top = cr ? r.top - cr.top : r.top
      const vh = cr ? cr.height : window.innerHeight
      progress.value = viewProgress({ top, height: r.height }, vh, options.range ?? 'cover')
    } else if (container) {
      progress.value = scrollProgressOf(container.scrollTop, container.scrollHeight, container.clientHeight)
    } else {
      const d = document.documentElement
      progress.value = scrollProgressOf(window.scrollY, d.scrollHeight, window.innerHeight)
    }
  }
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(read)
  }
  // The container may be a template ref that is still null at mount or changes later: re-bind the
  // scroll listener whenever it changes instead of silently listening to `window` forever.
  const bind = () => {
    const next = toValue(options.container) ?? window
    if (next === scroller) return
    scroller?.removeEventListener('scroll', onScroll)
    scroller = next
    scroller.addEventListener('scroll', onScroll, { passive: true })
    read()
  }
  onMounted(() => {
    bind()
    window.addEventListener('resize', onScroll, { passive: true })
    watch(() => toValue(options.container), bind, { flush: 'post' })
  })
  onBeforeUnmount(() => {
    scroller?.removeEventListener('scroll', onScroll)
    scroller = null
    window.removeEventListener('resize', onScroll)
    if (frame) cancelAnimationFrame(frame)
  })
  return progress
}
