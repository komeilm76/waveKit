export type ButtonGroupValue = string | number

export interface ButtonGroupItem {
  value: ButtonGroupValue
  label?: string
  /** SVG markup (trusted strings only — rendered with v-html). */
  icon?: string
  /** Required when there is no visible label. */
  ariaLabel?: string
  disabled?: boolean
}

/** What a selectable WButtonGroup offers the WButtons in its default slot (internal). */
export interface ButtonGroupContext {
  /** Selection is on (`select` is `single` or `multiple`). */
  readonly selectable: boolean
  readonly disabled: boolean
  isSelected(value: ButtonGroupValue): boolean
  toggle(value: ButtonGroupValue, e: MouseEvent): void
  /** A slotted button joins the group (for document order, `mandatory="force"`). Returns the leave function. */
  register(value: () => ButtonGroupValue | undefined, el: () => HTMLElement | null, disabled: () => boolean): () => void
}
