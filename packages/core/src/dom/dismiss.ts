/**
 * Light-dismiss for non-modal surfaces (menus, popovers, selects): close on pointer-down
 * outside the given elements, on Escape, and (optionally) when focus leaves.
 *
 * Uses `pointerdown` (not click) so the surface closes *before* the outside control reacts,
 * matching native behaviour — and checks `composedPath()` so it works inside shadow DOM.
 *
 * Nested surfaces (submenu → menu, select → popover) form a **layer stack**:
 *  - Escape closes only the top-most layer.
 *  - A pointer-down walks the stack from the top: every layer the pointer is *outside of* is
 *    dismissed, and the walk stops at the first layer that contains it. So clicking the
 *    parent menu closes just the submenu, clicking inside the submenu closes nothing, and
 *    clicking the page closes the whole chain — even though each layer is teleported
 *    separately and none of them contains the others in the DOM.
 */
export type DismissReason = 'outside' | 'escape' | 'focus-out'

export interface DismissOptions {
  /** Elements that count as "inside" (surface, anchor…). Evaluated lazily. */
  inside: () => Array<Element | null | undefined>
  onDismiss: (reason: DismissReason) => void
  /** Close when focus moves outside (default false — menus decide themselves). */
  closeOnFocusOut?: boolean
}

interface Layer {
  options: DismissOptions
}

const layers: Layer[] = []

function contains(layer: Layer, target: EventTarget | null, path: EventTarget[]): boolean {
  return layer.options
    .inside()
    .some((el) => el && (path.includes(el) || (target instanceof Node && el.contains(target))))
}

function onPointer(e: PointerEvent) {
  const path = e.composedPath?.() ?? []
  // Snapshot: dismiss callbacks remove their own layer synchronously.
  for (const layer of [...layers].reverse()) {
    if (contains(layer, e.target, path)) break
    layer.options.onDismiss('outside')
  }
}

function onKey(e: KeyboardEvent) {
  // Esc while an input method composes (Chinese, Japanese, Korean…) cancels the composition only.
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
  const top = layers[layers.length - 1]
  if (!top) return
  e.stopPropagation()
  top.options.onDismiss('escape')
}

function onFocus(e: FocusEvent) {
  const path = e.composedPath?.() ?? []
  for (const layer of [...layers]) {
    if (layer.options.closeOnFocusOut && !contains(layer, e.target, path)) layer.options.onDismiss('focus-out')
  }
}

function listen(on: boolean) {
  const m = on ? 'addEventListener' : 'removeEventListener'
  document[m]('pointerdown', onPointer as EventListener, true)
  document[m]('keydown', onKey as EventListener, true)
  document[m]('focusin', onFocus as EventListener)
}

export function onDismiss(options: DismissOptions): () => void {
  if (typeof document === 'undefined') return () => {}
  const layer: Layer = { options }
  if (layers.length === 0) listen(true)
  layers.push(layer)
  return () => {
    const i = layers.indexOf(layer)
    if (i < 0) return
    layers.splice(i, 1)
    if (layers.length === 0) listen(false)
  }
}

/**
 * Whether `target` sits in an open layer that was opened from inside `container`: its anchor
 * (or the anchor of the layer that anchor sits in, for submenus) is within `container`.
 *
 * Modal focus traps use this. A menu, select or picker inside a dialog is teleported to `<body>`,
 * outside the dialog's DOM, yet focus in it has not left the dialog.
 */
export function isInLayerOpenedFrom(target: Node, container: Element, depth = 0): boolean {
  if (depth > 8) return false
  for (const layer of layers) {
    const els = layer.options.inside().filter((el): el is Element => Boolean(el))
    if (!els.some((el) => el.contains(target))) continue
    for (const el of els) {
      if (el.contains(target)) continue // the surface itself; the others are its anchor(s)
      if (container.contains(el) || isInLayerOpenedFrom(el, container, depth + 1)) return true
    }
  }
  return false
}

/** Number of open dismissable layers (for tests and debugging). */
export function dismissLayerCount(): number {
  return layers.length
}
