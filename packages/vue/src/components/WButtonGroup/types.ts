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
