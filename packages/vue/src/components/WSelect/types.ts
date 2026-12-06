export interface SelectOption {
  value: string | number
  label: string
  disabled?: boolean
  /** Secondary line under the label. */
  description?: string
}
export type SelectValue = string | number
