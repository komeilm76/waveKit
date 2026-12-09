/**
 * "Is enough of this element visible?" — the shared IntersectionObserver rule behind `v-reveal`,
 * `v-motion`/WMotion `inView`, `useInView` and WInfiniteScroll.
 *
 * Two traps with a plain `threshold: amount` observer:
 *  - `isIntersecting` is true for *any* overlap, and the observer always fires once on observe, so a
 *    1 px sliver already counts as "in view" unless the ratio is checked.
 *  - An element taller than `1 / amount` viewports can never reach `amount` of its own area: a
 *    600 % tall section never hits 20 %, so it never reveals.
 *
 * So "enough" means: `amount` of the element **or** `amount` of the viewport (root) is covered.
 */
export interface InViewRule {
  /** Fraction (0–1) of the element, or of the viewport for tall elements. Default 0 (any overlap). */
  amount?: number
}

/** The observer thresholds for `amount` on this element (includes the tall-element threshold). */
export function inViewThresholds(el: Element, amount = 0, root: Element | null = null): number[] {
  if (amount <= 0) return [0]
  const h = el.getBoundingClientRect().height
  const rootH = root ? root.getBoundingClientRect().height : typeof window === 'undefined' ? 0 : window.innerHeight
  // The ratio at which `amount` of the viewport is covered (smaller than `amount` for tall elements).
  const tall = h > 0 && rootH > 0 ? Math.min(amount, (amount * rootH) / h) : amount
  return [...new Set([0, Math.max(0.001, Math.min(1, tall)), Math.min(1, amount)])].sort((a, b) => a - b)
}

/** True when the entry meets the rule (see the module comment). */
export function meetsInView(entry: IntersectionObserverEntry, amount = 0): boolean {
  if (!entry.isIntersecting) return false
  if (amount <= 0) return true
  if (entry.intersectionRatio >= amount - 1e-3) return true
  const rootH = entry.rootBounds?.height ?? 0
  return rootH > 0 && entry.intersectionRect.height >= rootH * amount - 0.5
}
