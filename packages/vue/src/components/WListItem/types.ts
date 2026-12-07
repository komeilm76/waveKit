export interface SwipeAction {
  /** Identifier emitted with the `action` event. */
  value: string
  /** Accessible label; also the quick-action button label for keyboard / mouse users. */
  label: string
  /** SVG markup for the icon (trusted strings only — rendered with v-html). */
  icon?: string
  color?: 'primary' | 'secondary' | 'tertiary' | 'error'
  /**
   * `true` (default): the item flies out on commit (archive / delete — the parent removes it).
   * `false`: snaps back after triggering (mark read, pin…).
   */
  dismiss?: boolean
}
