import { getTabbable } from '@wavekit/core'
import { getCurrentInstance, nextTick } from 'vue'

/**
 * True when a `focusout` leaves every given container (focus moved elsewhere or to nothing). Composite
 * controls (groups, two-thumb sliders, range pickers) use it to emit ONE `blur` for the whole control —
 * moving between their own parts is not a blur. Form validation ("show errors after blur") relies on it.
 */
export function focusLeaves(e: FocusEvent, ...containers: Array<Element | null | undefined>): boolean {
  const to = e.relatedTarget as Node | null
  return !to || !containers.some((c) => c?.contains(to))
}

const FOCUSABLE = ':is(input:not([type="hidden"]), button, select, textarea, [tabindex]):not(:disabled):not([tabindex="-1"])'

/**
 * Focus a composite field the way Tab would enter it: the element itself when it is focusable, else
 * its checked radio or roving tab stop (`tabindex="0"`), else its first focusable descendant. Used by
 * every field's exposed `focus()` and by `useForm` to land on the first invalid field.
 */
export function focusInto(el: Element | null | undefined, options?: FocusOptions): boolean {
  if (!el) return false
  const target = el.matches(FOCUSABLE)
    ? el
    : (el.querySelector<HTMLElement>('input:checked:not(:disabled), [tabindex="0"]:not(:disabled)') ?? el.querySelector<HTMLElement>(FOCUSABLE))
  if (!(target instanceof HTMLElement)) return false
  target.focus(options)
  return target.ownerDocument.activeElement === target
}

/**
 * The exposed `focus()` of a single-root field: call in `setup`, pass to `defineExpose`. Focuses
 * the root the way Tab would enter it (see `focusInto`).
 */
export function useExposedFocus(): (options?: FocusOptions) => void {
  const instance = getCurrentInstance()
  return (options) => {
    focusInto(instance?.subTree?.el as Element | null | undefined, options)
  }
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
 *
 * Forward first: when nothing follows the container yet, it waits for the DOM update before falling
 * back to an earlier element, because the control that follows often appears in that same update
 * (a "Show again" button rendered once the banner closes).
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
  if (tryFocus(prefer) || focusNearest(container, tryFocus, false)) return
  // Where the container sits, for when it is already gone after the update (no leave transition).
  const parent = container.parentElement
  const prev = container.previousSibling
  const next = container.nextSibling
  void nextTick(() => {
    const now = document.activeElement
    // The focus went somewhere on its own (an autofocus, the app): leave it there.
    if (now && now !== document.body && !container.contains(now)) return
    if (tryFocus(prefer)) return
    if (container.isConnected) {
      focusNearest(container, tryFocus, true)
      return
    }
    if (!parent?.isConnected) return
    // Gone: the first tabbable at or after its old place, else the last one before it. The old place
    // is just after its previous sibling, which the same update rarely touches (the next one is often
    // a placeholder that the update replaces), else just before its next sibling, else at the end of
    // its parent.
    const after = (ref: Node, el: HTMLElement) => !ref.contains(el) && !!(ref.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
    const kept = (n: Node | null) => (n?.isConnected && n.parentNode === parent ? n : null)
    const before = kept(prev)
    const anchor = before ? null : kept(next)
    const follows = (el: HTMLElement) =>
      before ? after(before, el) : anchor ? anchor === el || anchor.contains(el) || after(anchor, el) : after(parent, el)
    const all = getTabbable(document.body)
    const forward = all.filter(follows)
    const backward = all.filter((el) => !follows(el)).reverse()
    for (const el of [...forward, ...backward]) if (tryFocus(el)) return
  })
}

/** Focuses the nearest tabbable element after `container`, else (with `back`) before it. */
function focusNearest(container: Element, tryFocus: (el: HTMLElement) => boolean, back: boolean): boolean {
  const outside = getTabbable(document.body).filter((el) => !container.contains(el))
  const after = outside.filter((el) => container.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const before = back ? outside.filter((el) => container.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).reverse() : []
  for (const el of [...after, ...before]) if (tryFocus(el)) return true
  return false
}

/**
 * Focus a control because the pointer pressed it (a slider thumb after a press on its track). A
 * script focus would otherwise show the keyboard focus ring (Chrome shows it when the last focus was
 * not a mouse focus), and with it the value bubble, until the next click. `focusVisible: false` is
 * the standard opt-out (Chrome, Firefox 104+, Safari 18.4+); older engines ignore it.
 */
export function focusFromPointer(el: HTMLElement | null | undefined): void {
  el?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
}
