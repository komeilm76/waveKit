import { inViewThresholds, meetsInView } from '@wavekit/core'
import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * Whether an element is in the viewport (IntersectionObserver). `once` stops observing after
 * the first time it becomes visible — the usual choice for reveals.
 *
 * `amount` is honoured exactly (a 1 px sliver is not "in view" at `amount: 0.5`), and an element
 * taller than the viewport counts once it covers `amount` of the viewport — see core `meetsInView`.
 * A changed target (e.g. a `v-if`'d element) is re-observed.
 */
export function useInView(
  target: MaybeRefOrGetter<Element | null | undefined>,
  options: { once?: boolean; amount?: number; margin?: string; root?: Element | null } = {},
): Readonly<Ref<boolean>> {
  const visible = ref(false)
  let io: IntersectionObserver | null = null
  const stop = () => {
    io?.disconnect()
    io = null
  }
  const observe = (el: Element | null | undefined) => {
    stop()
    if (!el || (options.once && visible.value)) return
    if (typeof IntersectionObserver === 'undefined') {
      visible.value = true
      return
    }
    const amount = options.amount ?? 0
    io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (meetsInView(entry, amount)) {
          visible.value = true
          if (options.once) stop()
        } else if (!options.once) visible.value = false
      },
      { threshold: inViewThresholds(el, amount, options.root ?? null), rootMargin: options.margin ?? '0px', root: options.root ?? null },
    )
    io.observe(el)
  }
  onMounted(() => {
    observe(toValue(target))
    watch(() => toValue(target), observe, { flush: 'post' })
  })
  onBeforeUnmount(stop)
  return visible
}
