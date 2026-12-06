/**
 * Light-dismiss for non-modal surfaces (menus, popovers, selects): close on pointer-down
 * outside the given elements, on Escape, and (optionally) when focus leaves.
 *
 * Uses `pointerdown` (not click) so the surface closes *before* the outside control reacts,
 * matching native behaviour — and checks `composedPath()` so it works inside shadow DOM.
 * Nested surfaces are handled with a stack: Escape only closes the top-most one.
 */
const layers: object[] = []

export interface DismissOptions {
  /** Elements that count as "inside" (surface, anchor…). Evaluated lazily. */
  inside: () => Array<Element | null | undefined>
  onDismiss: (reason: 'outside' | 'escape' | 'focus-out') => void
  /** Close when focus moves outside (default false — menus decide themselves). */
  closeOnFocusOut?: boolean
}

export function onDismiss(options: DismissOptions): () => void {
  if (typeof document === 'undefined') return () => {}
  const layer = {}
  layers.push(layer)
  const isInside = (target: EventTarget | null, path: EventTarget[]) =>
    options.inside().some((el) => el && (path.includes(el) || (target instanceof Node && el.contains(target))))

  const onPointer = (e: PointerEvent) => {
    if (layers[layers.length - 1] !== layer) return
    if (!isInside(e.target, e.composedPath?.() ?? [])) options.onDismiss('outside')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || layers[layers.length - 1] !== layer) return
    e.stopPropagation()
    options.onDismiss('escape')
  }
  const onFocus = (e: FocusEvent) => {
    if (options.closeOnFocusOut && !isInside(e.target, e.composedPath?.() ?? [])) options.onDismiss('focus-out')
  }
  document.addEventListener('pointerdown', onPointer, true)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('focusin', onFocus)
  return () => {
    const i = layers.indexOf(layer)
    if (i >= 0) layers.splice(i, 1)
    document.removeEventListener('pointerdown', onPointer, true)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('focusin', onFocus)
  }
}
