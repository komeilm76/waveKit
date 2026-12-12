/**
 * Focus a control because the pointer pressed it (a slider thumb after a press on its track). A
 * script focus would otherwise show the keyboard focus ring (Chrome shows it when the last focus was
 * not a mouse focus), and with it the value bubble, until the next click. `focusVisible: false` is
 * the standard opt-out (Chrome, Firefox 104+, Safari 18.4+); older engines ignore it.
 */
export function focusFromPointer(el: HTMLElement | null | undefined): void {
  el?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
}
