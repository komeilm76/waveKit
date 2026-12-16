/**
 * Motion and layout guards from the deep review (headless-Chrome sweep of every story).
 *
 * Every state change sampled frame by frame in Chrome that snapped instead of easing got a
 * transition; each assertion pins one fix:
 *  - colour / background changes on hover, selection and activation blend with the effects spring;
 *  - inserted content (tree rows, the calendar's year grid, the switch's check / close glyph,
 *    a selected nav item's label) enters with motion instead of popping in;
 *  - layouts that pushed a 360 px phone viewport sideways stay inside it.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const stylesDir = fileURLToPath(new URL('../packages/core/src/styles/components', import.meta.url))
const css = (name: string) => readFileSync(join(stylesDir, `${name}.css`), 'utf8')
/** The body of the first rule whose selector is exactly `selector`. */
function rule(file: string, selector: string): string {
  const src = css(file)
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`^\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(src) // a rule that starts a line
  if (!m) throw new Error(`${file}.css: no rule for ${selector}`)
  return m[1]!
}
const transitions = (body: string, ...props: string[]) => {
  const t = /transition:([^;]*);/.exec(body)?.[1] ?? ''
  for (const p of props) expect(t, `transition includes ${p}`).toMatch(new RegExp(`(^|[\\s,])${p}\\s`))
}

describe('state changes ease instead of snapping', () => {
  it.each([
    ['tree-view', '.wk-tree__item', ['background-color', 'color']],
    ['chip', '.wk-chip__remove', ['background-color']],
    ['list-item', '.wk-list-item__quick-btn', ['background-color', 'color']],
    ['list-item', '.wk-list-item__content', ['transform', 'background-color', 'color']],
    ['data-table', '.wk-data-table__sort', ['background-color', 'color']],
    ['breadcrumbs', '.wk-breadcrumbs__link', ['background-color', 'color']],
    ['breadcrumbs', '.wk-breadcrumbs__ellipsis', ['background-color']],
    ['timeline', '.wk-timeline__dot', ['background-color', 'border-color', 'box-shadow']],
    ['fab', '.wk-fab', ['background-color', 'color']],
    ['switch', '.wk-switch__thumb::before', ['opacity', 'background-color']],
    ['switch', '.wk-switch__handle', ['background-color', 'box-shadow']],
  ] as const)('%s: %s transitions %j', (file, selector, props) => {
    transitions(rule(file, selector), ...props)
  })

  it('nav face fade, number-input stepper fade, tree checkbox fill', () => {
    expect(css('glass-nav')).toMatch(/\.wk-glass-nav__face \{ transition: opacity var\(--wk-duration-short2\) var\(--wk-ease-standard\); \}/)
    expect(css('number-input')).toMatch(/\.wk-number-input__button \{[^}]*transition: opacity/)
    expect(css('tree-view')).toMatch(/\.wk-tree__check \{[^}]*transition: background-color [^;]*border-color/)
  })

  it('the search trigger keeps its radius when focused (the ring no longer changes the shape)', () => {
    expect(rule('search', '.wk-search__trigger')).toMatch(/border-radius: var\(--wk-radius-xs\)/)
    expect(css('search')).not.toMatch(/\.wk-search__trigger:focus-visible \{[^}]*border-radius/)
  })
})

describe('inserted content enters with motion', () => {
  it('tree rows revealed after the first render slide in; the initial rows do not', () => {
    // gated on .wk-tree--ready (set after mount), so a page load doesn't animate every row
    expect(css('tree-view')).toMatch(/@starting-style \{ \.wk-tree--ready \.wk-tree__item \{ opacity: 0; translate: 0 -6px; \} \}/)
    // reduced motion: fade only
    expect(css('tree-view')).toMatch(/prefers-reduced-motion: reduce\) \{ \.wk-tree__item \{ transition-property: background-color, color, opacity; \}/)
  })

  it('the calendar year grid settles in; the check mark scales in', () => {
    expect(css('calendar')).toMatch(/@starting-style \{ \.wk-calendar__years \{ opacity: 0;/)
    expect(css('tree-view')).toMatch(/\.wk-tree__check svg \{[^}]*scale: 0\.6; transition: opacity [^;]*scale/)
  })

  it('the modal drawer slides on the spatial spring while the scrim fades; reduced motion pins both', () => {
    // the glass sheet: `translate` (the Material base drags with `transform`; they must not compose)
    const g = css('glass-nav')
    expect(g).toMatch(/\.wk-nav-drawer--glass\.wk-nav-drawer-enter-active \.wk-nav-drawer__panel \{ transition: translate var\(--wk-spring-default-spatial-duration\) var\(--wk-spring-default-spatial\); \}/)
    // leaving is faster than entering (the glass tabs' asymmetry)
    expect(g).toMatch(/\.wk-nav-drawer--glass\.wk-nav-drawer-leave-active \.wk-nav-drawer__panel \{ transition: translate var\(--wk-spring-fast-spatial-duration\) var\(--wk-spring-fast-spatial\); \}/)
    expect(g).toMatch(/\[data-wk-reduced-motion='true'\] \.wk-nav-drawer--glass \.wk-nav-drawer__panel \{ transition: none; \}/)
    // the Material sheet (the machinery base, shared values): `transform`, and the scrim fading
    const n = css('navigation')
    expect(n).toMatch(/\.wk-nav-drawer-enter-active \.wk-nav-drawer__panel \{ transition: transform var\(--wk-spring-default-spatial-duration\) var\(--wk-spring-default-spatial\); \}/)
    expect(n).toMatch(/\.wk-nav-drawer-enter-active, \.wk-nav-drawer-leave-active \{ transition: opacity/)
    expect(n).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.wk-nav-drawer-enter-from \.wk-nav-drawer__panel,/)
    expect(n).toMatch(/\[data-wk-reduced-motion='true'\] \.wk-nav-drawer-enter-active \.wk-nav-drawer__panel,/)
  })
})

describe('phone-width layout', () => {
  it('the FAB menu list is an overlay: a closed menu takes only the FAB’s room', () => {
    const list = rule('fab-menu', '.wk-fab-menu__list')
    expect(list).toMatch(/position: absolute/)
    expect(list).toMatch(/inset-block-end: calc\(100% \+ 8px\)/)
    expect(list).toMatch(/inset-inline-end: 0/)
  })

  it('theme-editor grids never grow past the editor (auto tracks take the content min-width)', () => {
    for (const s of ['.wk-theme-editor', '.wk-theme-editor__layout', '.wk-theme-editor__controls', '.wk-theme-editor__group']) {
      expect(rule('theme-editor', s), s).toMatch(/grid-template-columns: minmax\(0, 1fr\)/)
    }
  })
})
