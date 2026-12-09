/**
 * Disclosure groups (accordions, expansion panels): which panels are open.
 *
 * The open state is a single value (one panel at a time), an array (`multiple`), or null/undefined
 * (none). Shared by every adapter so Vue and React agree on toggling rules.
 */
export type DisclosureValue = string | number
export type DisclosureModel = DisclosureValue | readonly DisclosureValue[] | null | undefined

/** Whether `value` is open in `model`. */
export function isDisclosed(model: DisclosureModel, value: DisclosureValue): boolean {
  if (model == null) return false
  return Array.isArray(model) ? model.includes(value) : model === value
}

/**
 * The model after toggling `value`.
 *  - single (`multiple = false`): opening a panel closes the others; toggling the open one closes it (null);
 *  - multiple: returns a new array with `value` added or removed (order of opening is kept).
 * The input is never mutated.
 */
export function toggleDisclosure(model: DisclosureModel, value: DisclosureValue, multiple: boolean): DisclosureValue | DisclosureValue[] | null {
  const open = isDisclosed(model, value)
  if (!multiple) return open ? null : value
  const list: DisclosureValue[] = model == null ? [] : Array.isArray(model) ? [...model] : [model as DisclosureValue]
  return open ? list.filter((v) => v !== value) : [...list, value]
}
