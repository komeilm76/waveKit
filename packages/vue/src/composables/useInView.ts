import { onBeforeUnmount, onMounted, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * Whether an element is in the viewport (IntersectionObserver). `once` stops observing after
 * the first time it becomes visible — the usual choice for reveals.
 */
export function useInView(
  target: MaybeRefOrGetter<Element | null | undefined>,
  options: { once?: boolean; amount?: number; margin?: string; root?: Element | null } = {},
): Readonly<Ref<boolean>> {
  const visible = ref(false)
  let io: IntersectionObserver | null = null
  onMounted(() => {
    const el = toValue(target)
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      visible.value = true
      return
    }
    io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (entry.isIntersecting) {
          visible.value = true
          if (options.once) {
            io?.disconnect()
            io = null
          }
        } else if (!options.once) visible.value = false
      },
      { threshold: options.amount ?? 0, rootMargin: options.margin ?? '0px', root: options.root ?? null },
    )
    io.observe(el)
  })
  onBeforeUnmount(() => io?.disconnect())
  return visible
}
