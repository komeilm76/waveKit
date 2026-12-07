export interface NavItem {
  value: string | number
  label: string
  /** Inline SVG markup (rendered with v-html — only pass trusted strings) or use the `icon` slot. */
  icon?: string
  /** Filled variant shown while selected (M3: outlined → filled). */
  activeIcon?: string
  /** Renders a link instead of a button. */
  href?: string
  /** `true` = dot, number/string = count. */
  badge?: boolean | number | string
  /** Accessible badge text, e.g. "3 unread". */
  badgeLabel?: string
  disabled?: boolean
}
export type NavItemLayout = 'bar' | 'rail' | 'rail-expanded' | 'drawer'
