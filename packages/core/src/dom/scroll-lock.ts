/**
 * Reference-counted body scroll lock. Nested modals each call lockScroll(); the page only
 * unlocks when the last one releases.
 *
 * The scrollbar's space is kept so the layout does not jump sideways when it disappears (a classic
 * modal jank). Where supported this uses `scrollbar-gutter: stable`, which reserves the gutter on
 * whichever side the browser draws the scrollbar — the left in RTL documents in Chromium/Firefox —
 * and doesn't fight author padding. Older engines (Safari < 18.2, scrollbar always on the right)
 * fall back to adding the width to the root's computed `padding-right`.
 */
let locks = 0
let saved: { overflow: string; paddingRight: string; gutter: string } | null = null

const supportsGutter = () => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('scrollbar-gutter', 'stable')

export function lockScroll(): () => void {
  if (typeof document === 'undefined') return () => {}
  const root = document.documentElement
  if (locks === 0) {
    const scrollbar = window.innerWidth - root.clientWidth
    saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight, gutter: root.style.getPropertyValue('scrollbar-gutter') }
    if (scrollbar > 0) {
      if (supportsGutter()) root.style.setProperty('scrollbar-gutter', 'stable')
      else root.style.paddingRight = `${(parseFloat(getComputedStyle(root).paddingRight) || 0) + scrollbar}px`
    }
    root.style.overflow = 'hidden'
  }
  locks++
  let released = false
  return () => {
    if (released) return
    released = true
    locks--
    if (locks === 0 && saved) {
      root.style.overflow = saved.overflow
      root.style.paddingRight = saved.paddingRight
      if (saved.gutter) root.style.setProperty('scrollbar-gutter', saved.gutter)
      else root.style.removeProperty('scrollbar-gutter')
      saved = null
    }
  }
}

export function isScrollLocked(): boolean {
  return locks > 0
}
