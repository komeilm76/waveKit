/**
 * The shared density axis — one vocabulary, one token set, consumed by every family with a
 * vertical bulk (buttons, fields, list rows, menu rows). Same idea as the shared `size` and
 * `variant` contracts: declared once here, consumed everywhere.
 *
 * Material density semantics: `default` is the roomiest; `comfortable` is one step denser
 * (−8 px of height, −4 px of padding); `compact` is the densest (−16 / −8). The deltas are
 * custom properties (`--wk-density-height/padding/gap/row`, see core tokens.css) set by the
 * `[data-density]` attribute, so density CASCADES: one ancestor — app, card, toolbar, table —
 * densifies its whole subtree, and a component that needs its own density sets the attribute
 * on its root to override the context. That is why `default` emits nothing: setting
 * `[data-density="default"]` would *block* the inherited context instead of expressing it.
 */
export type Density = 'default' | 'comfortable' | 'compact'

/** Root-element attrs for a density; `default` (or unset) inherits the context and emits nothing. */
export function densityAttrs(density: Density | undefined): Record<string, string> {
  return density && density !== 'default' ? { 'data-density': density } : {}
}
