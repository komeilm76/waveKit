import { autoUpdate, computePosition, getDirection, getViewportRect, type Placement, type PositionOptions, type PositionResult } from '@wavekit/core'
import { onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

export interface UseFloatingOptions extends Omit<PositionOptions, 'placement' | 'cover'> {
  placement?: MaybeRefOrGetter<Placement>
  /** Lay the surface over the anchor (see `PositionOptions.cover`). */
  cover?: MaybeRefOrGetter<boolean | undefined>
}

/**
 * Positions `floating` next to `anchor` while `open` is true, and keeps it there on scroll,
 * resize, mobile-keyboard (visual viewport) changes and size changes.
 *
 * Returns reactive `styles` (fixed position, max sizes, transform-origin) and the resolved
 * placement, so surfaces can animate out of the side they are attached to.
 *
 * Alignment is logical: `bottom-start` lines the surface up with the anchor's inline-start edge,
 * which is its right edge in RTL (the side is physical; only top/bottom alignments mirror).
 */
export function logicalPlacement(placement: Placement, rtl: boolean): Placement {
  if (!rtl) return placement
  const [side, align] = placement.split('-') as [string, string | undefined]
  if ((side !== 'top' && side !== 'bottom') || !align) return placement
  return `${side}-${align === 'start' ? 'end' : 'start'}` as Placement
}

export function useFloating(
  anchor: Ref<HTMLElement | null | undefined>,
  floating: Ref<HTMLElement | null | undefined>,
  open: MaybeRefOrGetter<boolean>,
  options: UseFloatingOptions = {},
) {
  const result = shallowRef<PositionResult | null>(null)
  const styles = ref<Record<string, string>>({ position: 'fixed', left: '0px', top: '0px' })
  let stop: (() => void) | null = null

  function update() {
    const a = anchor.value
    const f = floating.value
    if (!a || !f) return
    const r = a.getBoundingClientRect()
    // Measure the natural size (without a previously applied max-height clamp).
    const prevMax = f.style.maxHeight
    f.style.maxHeight = ''
    const size = { width: f.offsetWidth, height: f.offsetHeight }
    f.style.maxHeight = prevMax
    const res = computePosition({ x: r.left, y: r.top, width: r.width, height: r.height }, size, getViewportRect(), {
      ...options,
      cover: toValue(options.cover) ?? false,
      placement: logicalPlacement(toValue(options.placement) ?? 'bottom', getDirection(a) === 'rtl'),
    })
    result.value = res
    styles.value = {
      position: 'fixed',
      left: `${res.x}px`,
      top: `${res.y}px`,
      maxHeight: `${res.maxHeight}px`,
      ...(options.matchWidth ? { minWidth: `${res.width}px` } : {}),
      transformOrigin: res.origin,
    }
  }

  watch(
    () => [toValue(open), anchor.value, floating.value] as const,
    ([isOpen, a, f]) => {
      stop?.()
      stop = null
      if (isOpen && a && f) stop = autoUpdate(a, f, update)
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(() => stop?.())

  return { styles, result, update }
}
