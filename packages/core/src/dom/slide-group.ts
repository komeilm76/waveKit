/**
 * Slide group geometry: where to scroll a row of items when the user pages back/forward or a
 * selected item should be centred. Framework-neutral and in *logical* pixels: offsets grow from the
 * inline start, so RTL callers convert once (see `logicalScroll`).
 */

/** An item's extent along the scroll axis, in content coordinates (0 = content start). */
export interface SlideSpan {
  start: number
  end: number
}

/**
 * Scroll offset for paging one "page" forward (`1`) or back (`-1`).
 *
 * Forward: the first item cut off at the end becomes the first item fully in view (just past the
 * `inset`, the width of the start-edge fade, so it is not drawn under the fade). Back mirrors this:
 * the last item cut off at the start becomes the last one fully in view. An item wider than the
 * viewport would make no progress that way, so the page falls back to the viewport size (less the
 * inset, keeping some context). The result is clamped to `[0, max]`.
 */
export function slidePageTarget(items: readonly SlideSpan[], scroll: number, size: number, max: number, direction: 1 | -1, inset = 0): number {
  const clamp = (v: number) => Math.min(max, Math.max(0, v))
  const EPS = 0.5
  if (direction === 1) {
    const end = scroll + size
    const cut = items.find((it) => it.end > end + EPS)
    let target = cut ? cut.start - inset : max
    if (target <= scroll + EPS) target = scroll + size - inset
    return clamp(target)
  }
  let cut: SlideSpan | undefined
  for (const it of items) if (it.start < scroll - EPS) cut = it
  let target = cut ? cut.end - size + inset : 0
  if (target >= scroll - EPS) target = scroll - size + inset
  return clamp(target)
}

/** Scroll offset that centres `item` in a viewport of `size`, clamped to `[0, max]`. */
export function slideCenterTarget(item: SlideSpan, size: number, max: number): number {
  return Math.min(max, Math.max(0, (item.start + item.end) / 2 - size / 2))
}

/**
 * Scroll offset that brings `item` fully into view with the least movement (keeping `inset` clear
 * of each edge's fade), or the current offset when it already is.
 */
export function slideRevealTarget(item: SlideSpan, scroll: number, size: number, max: number, inset = 0): number {
  const clamp = (v: number) => Math.min(max, Math.max(0, v))
  if (item.start - inset < scroll) return clamp(item.start - inset)
  if (item.end + inset > scroll + size) return clamp(Math.min(item.start - inset, item.end + inset - size))
  return scroll
}

/**
 * Converts a horizontal `scrollLeft` to a logical offset from the inline start, and back. In RTL,
 * browsers report 0 at the start and negative values towards the end.
 */
export function logicalScroll(scrollLeft: number, rtl: boolean): number {
  return rtl ? -scrollLeft : scrollLeft
}
