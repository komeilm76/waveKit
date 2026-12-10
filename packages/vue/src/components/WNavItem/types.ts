export interface NavItem {
  value: string | number
  label: string
  /** Inline SVG markup (rendered with v-html — only pass trusted strings) or use the `icon` slot. */
  icon?: string
  /** Filled variant shown while selected (M3: outlined → filled). */
  activeIcon?: string
  /** Renders a link instead of a button. */
  href?: string
  /**
   * Router location for client-side navigation: rendered with `NuxtLink` / `RouterLink` when the
   * app registers one, otherwise as `<a href>` (string `to` only). Bind the container's `v-model`
   * to the current route to mark the active destination.
   */
  to?: string | Record<string, unknown>
  /** `true` = dot, number/string = count. */
  badge?: boolean | number | string
  /** Accessible badge text, e.g. "3 unread". */
  badgeLabel?: string
  disabled?: boolean
}
export type NavItemLayout = 'bar' | 'rail' | 'rail-expanded' | 'drawer'
/** A labelled group of destinations (WNavigationDrawer `sections`). */
export interface NavSection {
  /** Section headline; without one the section is only set apart by a divider. */
  label?: string
  items: NavItem[]
}
