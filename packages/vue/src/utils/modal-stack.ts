/**
 * Open modal surfaces (WDialog, WGlassAlert, modal WSideSheet and WNavigationDrawer), top-most
 * last. Only the top one reacts to Esc, so an alert opened from a dialog ("Discard changes?") takes
 * Esc for itself instead of both closing. Dialogs and alerts listen on `document`, where
 * `stopPropagation` cannot keep the other's listener from running; sheets and drawers listen on
 * their panel, which a dialog declared inside them (teleport off) bubbles through. Hence one shared
 * stack. Symbols, not ids: ids can collide when several Vue apps share a page.
 */
const stack: symbol[] = []

export function pushModal(token: symbol): void {
  if (!stack.includes(token)) stack.push(token)
}

export function removeModal(token: symbol): void {
  const i = stack.indexOf(token)
  if (i >= 0) stack.splice(i, 1)
}

export function isTopModal(token: symbol): boolean {
  return stack.length > 0 && stack[stack.length - 1] === token
}
