export interface FabMenuItem {
  value: string | number
  label: string
  /** SVG markup (trusted strings only — rendered with v-html). */
  icon?: string
  disabled?: boolean
}
