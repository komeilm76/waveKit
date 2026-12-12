import { nextTick, onBeforeUnmount, ref, watch, type Ref, type WatchSource } from 'vue'

/**
 * A format hint over a text field's input: the typed text (invisible, it only holds the room)
 * followed by the rest of the shape, dimmed (`09:3` + `-`, `(12` + `_) ___-____`). Shared by
 * WTimeInput and WMaskInput.
 *
 * The overlay copies the input's box and font, so the hint starts exactly where the text ends. In an
 * end-aligned field (an RTL page: a `dir="ltr"` input hugs the right edge) room is reserved after the
 * text as padding on the right plus an equal negative margin on the (empty) left, so the input's
 * outer size, and the field's, never changes. The overlay is placed again whenever the field is
 * resized while it shows (rotation, a web font arriving); reserving room can't change the size, so
 * that can't loop.
 */
export function useFormatHint(options: {
  /** The element the overlay is positioned in (`position: relative`). */
  wrap: Ref<HTMLElement | null>
  input: () => HTMLInputElement | null
  shown: Ref<boolean>
  /** Anything that changes the hint's text. */
  deps: WatchSource[]
}) {
  const { wrap, input, shown } = options
  const hintBox = ref<Record<string, string>>({})
  /** The dimmed rest-of-shape element (its width is the room reserved in end-aligned fields). */
  const hintEl = ref<HTMLElement | null>(null)

  let reserved = 0
  let basePad = '0px'
  function reserve(el: HTMLInputElement, px: number) {
    reserved = px
    el.style.paddingRight = px ? `calc(${basePad} + ${px}px)` : ''
    el.style.marginLeft = px ? `${-px}px` : ''
  }
  function place() {
    const el = input()
    const box = wrap.value
    if (!el || !box) return
    if (!shown.value) {
      if (reserved) reserve(el, 0)
      return
    }
    const cs = getComputedStyle(el)
    if (!reserved) basePad = cs.paddingRight || '0px'
    // The input's box without the reserved room.
    const ir = el.getBoundingClientRect()
    const wr = box.getBoundingClientRect()
    const endAligned = cs.textAlign === 'end' || cs.textAlign === 'right'
    hintBox.value = {
      left: `${ir.left - wr.left + reserved}px`,
      top: `${ir.top - wr.top}px`,
      width: `${ir.width - reserved}px`,
      height: `${ir.height}px`,
      // Longhands: the `font` shorthand reads back empty in Chrome when it can't express every part.
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      letterSpacing: cs.letterSpacing,
      direction: cs.direction,
      paddingLeft: cs.paddingLeft,
      paddingRight: basePad,
      justifyContent: endAligned ? 'flex-end' : 'flex-start',
    }
    reserve(el, endAligned ? (hintEl.value?.offsetWidth ?? 0) : 0)
  }
  watch([shown, ...options.deps], () => nextTick(place), { flush: 'post' })

  let ro: ResizeObserver | null = null
  watch(shown, (on) => {
    ro?.disconnect()
    ro = null
    if (on && wrap.value && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => place())
      ro.observe(wrap.value)
    }
  })
  onBeforeUnmount(() => ro?.disconnect())

  return { hintBox, hintEl, place }
}
