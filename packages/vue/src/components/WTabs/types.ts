export interface TabItem {
  value: string | number
  label: string
  disabled?: boolean
  /** SVG markup for an icon (trusted strings only). Stacked above the label on primary tabs, inline on secondary. */
  icon?: string
  /** Small count / dot shown next to the label. */
  badge?: string | number
}
