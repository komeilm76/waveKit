/**
 * Focus trap for modal surfaces (WAI-ARIA dialog pattern):
 *  - moves focus into the container on activate (first [autofocus], else first tabbable, else container)
 *  - Tab / Shift+Tab cycle inside the container
 *  - focus that escapes (e.g. click on the backdrop, programmatic focus) is pulled back
 *  - on deactivate, focus returns to the element that opened the surface
 *  - traps stack: opening a nested modal pauses the one below it, closing resumes it
 *    (without this, two traps fight over focus forever)
 *  - focus in a light-dismiss layer (menu, select, picker) opened from inside the container counts
 *    as inside, although the layer is teleported elsewhere in the DOM
 */
import { isInLayerOpenedFrom } from './dismiss.ts'

const TABBABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export function getTabbable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) => !el.hasAttribute('inert') && el.getAttribute('aria-hidden') !== 'true' && !el.closest('[inert]'),
  )
}

/** Active traps, top-most last. Only the top trap reacts to Tab / focus changes. */
const trapStack: FocusTrap[] = []

export interface FocusTrap {
  activate(): void
  deactivate(): void
  readonly active: boolean
}

export function createFocusTrap(container: HTMLElement, options: { initialFocus?: () => HTMLElement | null; returnFocus?: boolean } = {}): FocusTrap {
  const { returnFocus = true } = options
  let previous: HTMLElement | null = null
  let active = false
  const isTop = () => trapStack[trapStack.length - 1] === trap

  function focusFirst(): void {
    const initial = options.initialFocus?.() ?? container.querySelector<HTMLElement>('[autofocus]') ?? getTabbable(container)[0]
    const target = initial ?? container
    if (target === container && !container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || !isTop()) return
    const items = getTabbable(container)
    if (items.length === 0) {
      e.preventDefault()
      container.focus()
      return
    }
    const first = items[0]!
    const last = items[items.length - 1]!
    const current = document.activeElement
    if (e.shiftKey && (current === first || current === container)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && current === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function onFocusIn(e: FocusEvent): void {
    const target = e.target as Node
    // Focus in a menu / select / picker opened from inside the container is still inside: those
    // surfaces are teleported to <body>, so the DOM does not say so.
    if (isTop() && !container.contains(target) && !isInLayerOpenedFrom(target, container)) focusFirst()
  }

  const trap: FocusTrap = {
    get active() {
      return active
    },
    activate() {
      if (active) return
      active = true
      previous = document.activeElement as HTMLElement | null
      trapStack.push(trap)
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('focusin', onFocusIn)
      focusFirst()
    },
    deactivate() {
      if (!active) return
      active = false
      const index = trapStack.indexOf(trap)
      if (index >= 0) trapStack.splice(index, 1)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn)
      if (returnFocus && previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true })
      previous = null
    },
  }
  return trap
}
