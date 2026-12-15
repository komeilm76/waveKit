/** Types shared by the liquid-glass navigation trio (WNavigationBar / WNavigationRail / WNavigationDrawer). */
export interface NavItem {
  value: string | number
  label: string
  /** Inline SVG markup (rendered with v-html — only pass trusted strings) or use the `icon` slot. */
  icon?: string
  /** Variant shown while the destination is selected (outlined → filled). */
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
/** A labelled group of destinations (WNavigationDrawer `sections`). */
export interface NavSection {
  /** Section headline; without one the section is only set apart by a divider. */
  label?: string
  items: NavItem[]
}
/** The lifted lens's shape — the glass tabs' `curvature`. */
export type GlassCurvature = 'convex' | 'concave' | 'lip' | 'saddle' | 'saddle-inverse'
/** The lifted lens's size against the list — the glass tabs' `bubble`. */
export type GlassBubble = 'inset' | 'onset' | 'outset'
/** Icon above the label (stacked) or beside it (inline) — the glass tabs' `iconLayout`. */
export type NavIconLayout = 'stacked' | 'inline'
