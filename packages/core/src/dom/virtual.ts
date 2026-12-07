/**
 * Fixed-size list virtualisation maths (pure) + scroll-parent lookup.
 *
 * Only the rows inside the viewport (plus `overscan` on each side) are rendered; two spacers
 * keep the scrollbar honest. Fixed row height is a deliberate constraint: option rows in a
 * listbox have uniform height, and it makes every calculation O(1) — no measuring pass, no
 * scroll jumps, works identically in every framework adapter.
 */
export interface VirtualRange {
  /** First rendered index (inclusive). */
  start: number
  /** Last rendered index (exclusive). */
  end: number
  /** Spacer size before the first rendered row (px). */
  before: number
  /** Spacer size after the last rendered row (px). */
  after: number
  /** Total content size (px). */
  total: number
}

export function computeVirtualRange(count: number, itemSize: number, scrollOffset: number, viewportSize: number, overscan = 6): VirtualRange {
  const total = count * itemSize
  if (count <= 0 || itemSize <= 0) return { start: 0, end: 0, before: 0, after: 0, total: 0 }
  const first = Math.min(count - 1, Math.floor(Math.max(0, scrollOffset) / itemSize))
  const visible = Math.ceil(Math.max(0, viewportSize) / itemSize) + 1
  const start = Math.max(0, first - overscan)
  const end = Math.min(count, first + visible + overscan)
  return { start, end, before: start * itemSize, after: (count - end) * itemSize, total }
}

/**
 * Scroll offset that brings row `index` fully into view with the minimum movement
 * (unchanged if it is already visible) — the same rule as `scrollIntoView({block:'nearest'})`.
 */
export function scrollToReveal(index: number, itemSize: number, scrollOffset: number, viewportSize: number): number {
  const top = index * itemSize
  const bottom = top + itemSize
  if (top < scrollOffset) return Math.max(0, top)
  if (bottom > scrollOffset + viewportSize) return Math.max(0, bottom - viewportSize)
  return scrollOffset
}

/** Nearest ancestor that scrolls vertically (or the document scroller). */
export function getScrollParent(el: Element | null | undefined): HTMLElement | null {
  if (typeof document === 'undefined') return null
  let node = el?.parentElement ?? null
  while (node && node !== document.body) {
    const oy = getComputedStyle(node).overflowY
    if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return node
    node = node.parentElement
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}
