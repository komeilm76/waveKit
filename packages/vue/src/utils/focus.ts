/**
 * True when a `focusout` leaves every given container (focus moved elsewhere or to nothing). Composite
 * controls (groups, two-thumb sliders, range pickers) use it to emit ONE `blur` for the whole control —
 * moving between their own parts is not a blur. Form validation ("show errors after blur") relies on it.
 */
export function focusLeaves(e: FocusEvent, ...containers: Array<Element | null | undefined>): boolean {
  const to = e.relatedTarget as Node | null
  return !to || !containers.some((c) => c?.contains(to))
}
