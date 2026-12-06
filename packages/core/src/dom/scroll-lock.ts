/**
 * Reference-counted body scroll lock. Nested modals each call lockScroll(); the page only
 * unlocks when the last one releases. The scrollbar width is compensated with padding so the
 * layout does not jump sideways when the scrollbar disappears (a classic modal jank).
 */
let locks = 0
let saved: { overflow: string; paddingRight: string } | null = null

export function lockScroll(): () => void {
  if (typeof document === 'undefined') return () => {}
  const root = document.documentElement
  if (locks === 0) {
    const scrollbar = window.innerWidth - root.clientWidth
    saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight }
    root.style.overflow = 'hidden'
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`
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
      saved = null
    }
  }
}

export function isScrollLocked(): boolean {
  return locks > 0
}
