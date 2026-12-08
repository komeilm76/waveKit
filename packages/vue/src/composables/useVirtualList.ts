import { computeVirtualRange, getScrollParent, scrollToReveal, type VirtualRange } from '@wavekit/core'
import { onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

export interface UseVirtualListOptions {
  /** Turn virtualisation on/off (off = every row rendered). */
  enabled: MaybeRefOrGetter<boolean>
  count: MaybeRefOrGetter<number>
  /** The list element (rows are its children); its scroll parent is found automatically. */
  list: Readonly<Ref<HTMLElement | null>>
  /** Row height in px; re-measured from the first rendered row matching `itemSelector`. */
  itemSize?: number
  /** Selector of a rendered row (default `[role="option"]`; tables use their row class). */
  itemSelector?: string
  overscan?: number
}

/**
 * Fixed-row virtual list for listboxes (WSelect, WCombobox). Renders only visible rows,
 * keeps spacer sizes for an honest scrollbar, and `reveal(i)` guarantees row `i` is in the
 * DOM *synchronously* — required for `aria-activedescendant`, which must point at an
 * existing element.
 */
export function useVirtualList(options: UseVirtualListOptions) {
  const itemSize = ref(options.itemSize ?? 48)
  const overscan = options.overscan ?? 6
  const full = (): VirtualRange => {
    const n = toValue(options.count)
    return { start: 0, end: n, before: 0, after: 0, total: n * itemSize.value }
  }
  const range = shallowRef<VirtualRange>(full())
  let scroller: HTMLElement | null = null

  /** Offset of the list's top inside the scroller's content. */
  function listOffset(): number {
    const list = options.list.value
    if (!scroller || !list) return 0
    return list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
  }
  const viewport = () => scroller?.clientHeight || 320

  function measure() {
    const row = options.list.value?.querySelector<HTMLElement>(options.itemSelector ?? '[role="option"]')
    if (row && row.offsetHeight > 0) itemSize.value = row.offsetHeight
  }

  function update() {
    if (!toValue(options.enabled)) {
      range.value = full()
      return
    }
    const offset = scroller ? scroller.scrollTop - listOffset() : 0
    range.value = computeVirtualRange(toValue(options.count), itemSize.value, offset, viewport(), overscan)
  }

  /** Scroll row `index` into view (minimum movement) and make sure it is rendered now. */
  function reveal(index: number) {
    if (index < 0) return
    if (!toValue(options.enabled)) {
      options.list.value?.children[index]?.scrollIntoView?.({ block: 'nearest' })
      return
    }
    const base = listOffset()
    const current = (scroller?.scrollTop ?? 0) - base
    const next = scrollToReveal(index, itemSize.value, current, viewport())
    if (scroller && next !== current) scroller.scrollTop = next + base
    // Compute from the *intended* offset: don't wait for a scroll event (or trust scrollTop).
    range.value = computeVirtualRange(toValue(options.count), itemSize.value, next, viewport(), overscan)
  }

  let frame = 0
  const onScroll = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      update()
    })
  }

  watch(
    options.list,
    (list) => {
      scroller?.removeEventListener('scroll', onScroll)
      scroller = list ? getScrollParent(list) : null
      scroller?.addEventListener('scroll', onScroll, { passive: true })
      if (list) {
        measure()
        update()
      }
    },
    { flush: 'post', immediate: true },
  )
  watch(() => [toValue(options.count), toValue(options.enabled)], update)
  onBeforeUnmount(() => {
    scroller?.removeEventListener('scroll', onScroll)
    if (frame) cancelAnimationFrame(frame)
  })

  return { range, reveal, update, measure, itemSize }
}
