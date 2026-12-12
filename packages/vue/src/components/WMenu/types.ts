export interface MenuItem {
  value: string | number
  label: string
  disabled?: boolean
  /** Destructive action (rendered in the error colour). */
  danger?: boolean
  /** Inline SVG markup or text for a leading icon. */
  icon?: string
  /** Keyboard shortcut hint, e.g. "⌘C". Display only. */
  shortcut?: string
  /** Checkable item → role="menuitemcheckbox". */
  checked?: boolean
  /** Draw a divider *before* this item. */
  divider?: boolean
  /** Nested items → this item opens a submenu (→ / Enter / hover / tap). */
  children?: MenuItem[]
}

/** How a root glass menu comes out of its button: `grow` (the glass grows out of it) or `drop` (it falls away as a drop and fills out, as on iOS). */
export type GlassMenuMotion = 'grow' | 'drop'
