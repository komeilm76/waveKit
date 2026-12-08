/**
 * Ripple — touch/press feedback that originates from the contact point.
 *
 * UX details that matter (and most libraries skip):
 *  - On touch, the ripple is delayed ~70 ms so that starting a scroll does NOT flash every item
 *    the finger passes over (`pointercancel` arrives first and aborts it).
 *  - A ripple stays visible for a minimum time so very quick taps are still perceivable.
 *  - Keyboard activation (Enter / Space) produces a centred ripple — keyboard users get the
 *    same feedback as pointer users.
 *  - Ripples live in an `overflow: hidden` container that inherits the border radius, so the
 *    host itself is never clipped (badges, focus rings and tooltips keep working).
 */
export interface RippleOptions {
  /** Always start from the centre (icon buttons, checkboxes). A getter is read on every press. */
  centered?: boolean | (() => boolean)
  /** Return true to suppress ripples (e.g. disabled state). */
  disabled?: () => boolean
  /** Delay before showing on touch, in ms. */
  touchDelay?: number
  /** Minimum visible time in ms. */
  minDuration?: number
}

const KEYS = new Set(['Enter', ' '])

export function attachRipple(host: HTMLElement, options: RippleOptions = {}): () => void {
  const { centered = false, disabled = () => false, touchDelay = 70, minDuration = 225 } = options
  let container: HTMLSpanElement | null = null
  let active: { el: HTMLSpanElement; start: number } | null = null
  let pendingTouch: ReturnType<typeof setTimeout> | null = null

  if (typeof getComputedStyle === 'function' && getComputedStyle(host).position === 'static') {
    host.style.position = 'relative'
  }

  function ensureContainer(): HTMLSpanElement {
    if (container && container.isConnected) return container
    container = document.createElement('span')
    container.className = 'wk-ripple-container'
    container.setAttribute('aria-hidden', 'true')
    host.appendChild(container)
    return container
  }

  function spawn(clientX: number | null, clientY: number | null): void {
    release()
    const rect = host.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const fromCentre = typeof centered === 'function' ? centered() : centered
    const x = fromCentre || clientX === null ? w / 2 : clientX - rect.left
    const y = fromCentre || clientY === null ? h / 2 : (clientY ?? 0) - rect.top
    const r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y))
    const el = document.createElement('span')
    el.className = 'wk-ripple'
    el.style.width = el.style.height = `${r * 2}px`
    el.style.left = `${x - r}px`
    el.style.top = `${y - r}px`
    ensureContainer().appendChild(el)
    active = { el, start: performance.now() }
  }

  function release(): void {
    if (pendingTouch) {
      clearTimeout(pendingTouch)
      pendingTouch = null
    }
    if (!active) return
    const { el, start } = active
    active = null
    const wait = Math.max(0, minDuration - (performance.now() - start))
    setTimeout(() => {
      el.classList.add('wk-ripple--out')
      setTimeout(() => el.remove(), 400)
    }, wait)
  }

  function cancel(): void {
    if (pendingTouch) {
      clearTimeout(pendingTouch)
      pendingTouch = null
    }
    release()
  }

  function onPointerDown(e: PointerEvent): void {
    if (disabled() || e.button > 0) return
    const { clientX, clientY } = e
    if (e.pointerType === 'touch' && touchDelay > 0) {
      pendingTouch = setTimeout(() => {
        pendingTouch = null
        spawn(clientX, clientY)
      }, touchDelay)
    } else {
      spawn(clientX, clientY)
    }
    window.addEventListener('pointerup', onPointerUp, { once: true })
  }

  function onPointerUp(): void {
    // A quick tap released before the touch delay still deserves visible feedback.
    if (pendingTouch) {
      clearTimeout(pendingTouch)
      pendingTouch = null
      spawn(null, null)
    }
    release()
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (disabled() || e.repeat || !KEYS.has(e.key)) return
    spawn(null, null)
  }

  host.addEventListener('pointerdown', onPointerDown)
  host.addEventListener('pointercancel', cancel)
  host.addEventListener('pointerleave', release)
  host.addEventListener('keydown', onKeyDown)
  host.addEventListener('keyup', release)
  host.addEventListener('blur', release)

  return () => {
    cancel()
    host.removeEventListener('pointerdown', onPointerDown)
    host.removeEventListener('pointercancel', cancel)
    host.removeEventListener('pointerleave', release)
    host.removeEventListener('keydown', onKeyDown)
    host.removeEventListener('keyup', release)
    host.removeEventListener('blur', release)
    window.removeEventListener('pointerup', onPointerUp)
    container?.remove()
    container = null
  }
}
