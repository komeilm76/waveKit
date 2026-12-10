import { getTabbable } from '@wavekit/core'

/**
 * True when a `focusout` leaves every given container (focus moved elsewhere or to nothing). Composite
 * controls (groups, two-thumb sliders, range pickers) use it to emit ONE `blur` for the whole control —
 * moving between their own parts is not a blur. Form validation ("show errors after blur") relies on it.
 */
export function focusLeaves(e: FocusEvent, ...containers: Array<Element | null | undefined>): boolean {
  const to = e.relatedTarget as Node | null
  return !to || !containers.some((c) => c?.contains(to))
}

function visible(el: HTMLElement): boolean {
  if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)
  if (getComputedStyle(el).visibility === 'hidden') return false
  for (let a: Element | null = el; a; a = a.parentElement) if (getComputedStyle(a).display === 'none') return false
  return true
}

/**
 * Call right before `container` disappears (closed alert, collapsed panel, hidden standard sheet):
 * when it holds the focus, focus moves to `prefer` (e.g. the button that opened it) if that can
 * take it, else to the nearest tabbable element after the container, else the one before it.
 * Without this, focus drops to `<body>` and keyboard / screen-reader users start over from the top.
 */
export function rescueFocus(container: Element | null | undefined, prefer?: HTMLElement | null): void {
  if (typeof document === 'undefined' || !container) return
  const active = document.activeElement
  if (!active || !container.contains(active)) return
  const tryFocus = (el: HTMLElement | null | undefined) => {
    if (!el || !el.isConnected || container.contains(el) || !visible(el)) return false
    el.focus()
    return document.activeElement === el
  }
  if (tryFocus(prefer)) return
  const outside = getTabbable(document.body).filter((el) => !container.contains(el))
  const after = outside.filter((el) => container.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const before = outside.filter((el) => container.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).reverse()
  for (const el of [...after, ...before]) if (tryFocus(el)) return
}
