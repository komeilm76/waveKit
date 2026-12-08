/**
 * Scroll-linked progress maths, shared by the JS fallback and mirrored by CSS
 * `animation-timeline: view()` ranges, so both paths look the same.
 *
 * | range     | 0 when…                          | 1 when…                          |
 * |-----------|----------------------------------|----------------------------------|
 * | `cover`   | top edge enters the bottom       | bottom edge leaves the top       |
 * | `contain` | element fully visible (bottom in)| top edge reaches the top         |
 * | `entry`   | top edge enters the bottom       | bottom edge is in (fully entered)|
 * | `exit`    | top edge reaches the top         | bottom edge leaves the top       |
 */
export type ViewRange = 'cover' | 'contain' | 'entry' | 'exit'

export function viewProgress(rect: { top: number; height: number }, viewport: number, range: ViewRange = 'cover'): number {
  const { top, height } = rect
  const bottom = top + height
  let p: number
  switch (range) {
    case 'entry':
      p = height > 0 ? (viewport - top) / height : top < viewport ? 1 : 0
      break
    case 'exit':
      p = height > 0 ? -top / height : top < 0 ? 1 : 0
      break
    case 'contain': {
      const span = viewport - height
      p = span !== 0 ? (viewport - bottom) / span : 0
      break
    }
    default:
      p = (viewport - top) / (viewport + height)
  }
  return Math.min(1, Math.max(0, p))
}

/** Progress of a scroll container (0 at the top, 1 at the end). */
export function scrollProgressOf(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  const max = scrollHeight - clientHeight
  return max > 0 ? Math.min(1, Math.max(0, scrollTop / max)) : 0
}

export function supportsScrollTimeline(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()')
}

/** View Transitions API (same-document), with a graceful fallback that just applies the update. */
export function supportsViewTransitions(): boolean {
  return typeof document !== 'undefined' && typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function'
}

export async function withViewTransition(update: () => void | Promise<void>, options: { reducedMotion?: boolean } = {}): Promise<void> {
  const doc = typeof document !== 'undefined' ? (document as Document & { startViewTransition?: (cb: () => unknown) => { finished: Promise<void>; updateCallbackDone: Promise<void> } }) : null
  if (!doc?.startViewTransition || options.reducedMotion) {
    await update()
    return
  }
  const vt = doc.startViewTransition(() => update())
  await vt.updateCallbackDone
  await vt.finished.catch(() => undefined)
}
