export interface TabItem {
  value: string | number
  label: string
  disabled?: boolean
  /** Small count / dot shown next to the label. */
  badge?: string | number
}
