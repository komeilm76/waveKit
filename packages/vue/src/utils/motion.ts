/**
 * Resolves once every finite CSS transition / animation running on `el` or inside it has ended —
 * at once when nothing moves (reduced motion, no styles) or without the Web Animations API (jsdom,
 * old engines). Cancelled animations count as ended, and endless ones (a spinner) are ignored.
 * Call it after the DOM change that starts the motion has rendered (`nextTick`).
 */
export async function motionSettled(el: Element | null | undefined): Promise<void> {
  if (!el || typeof el.getAnimations !== 'function') return
  const running = el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
  await Promise.allSettled(running.map((a) => a.finished))
}
