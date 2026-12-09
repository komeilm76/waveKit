/**
 * Interaction-state and positioning guards for the shared component CSS (v1.0 state review).
 *
 * Found with a headless-Chrome pass over every story (real hover, keyboard focus, mouse press, and
 * geometry checks); each assertion pins one fix so it cannot regress silently:
 *  - hover rules only apply on devices that can hover (no sticky hover after a tap);
 *  - pressed feedback never fires on a disabled control;
 *  - wrapped icons (`<span v-html>`, icon components) are sized and centred like bare SVGs;
 *  - field labels keep their descenders, fields fill their width, focused error fields are
 *    distinguishable from unfocused ones.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const stylesDir = fileURLToPath(new URL('../packages/core/src/styles/components', import.meta.url))
const css = (name: string) => readFileSync(join(stylesDir, `${name}.css`), 'utf8')
const files = readdirSync(stylesDir).filter((f) => f.endsWith('.css') && f !== 'index.css')

interface Rule {
  file: string
  selector: string
  body: string
  /** Enclosing at-rule / rule preludes, outermost first. */
  context: string[]
}

/** Tiny brace walker: enough for our hand-written CSS (no strings containing braces). */
function rules(file: string): Rule[] {
  const src = css(file.replace(/\.css$/, '')).replace(/\/\*[\s\S]*?\*\//g, '')
  const out: Rule[] = []
  const stack: { prelude: string; start: number }[] = []
  let buf = ''
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (ch === '{') {
      stack.push({ prelude: buf.trim(), start: i + 1 })
      buf = ''
    } else if (ch === '}') {
      const open = stack.pop()
      if (open && !open.prelude.startsWith('@')) {
        out.push({ file, selector: open.prelude, body: src.slice(open.start, i), context: stack.map((s) => s.prelude) })
      }
      buf = ''
    } else if (ch === ';') {
      buf = ''
    } else {
      buf += ch
    }
  }
  return out
}
const all = files.flatMap(rules)
const inReducedMotion = (r: Rule) => r.context.some((c) => c.includes('prefers-reduced-motion'))

describe('state styles — hover', () => {
  it('every :hover rule sits inside @media (hover: hover) (touch taps must not leave a sticky hover)', () => {
    const offenders = all
      .filter((r) => r.selector.includes(':hover') && !inReducedMotion(r))
      .filter((r) => !r.context.some((c) => /\(hover:\s*hover\)/.test(c)))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
  })
})

describe('state styles — pressed', () => {
  // Components whose disabled root sets `pointer-events: none` cannot become :active, and some
  // controls have no disabled state at all; everything else must exclude disabled explicitly.
  const exempt: Record<string, string> = {
    'field.css': '.wk-field--disabled { pointer-events: none }',
    'search.css': '.wk-search--disabled { pointer-events: none }',
    'file-upload.css': '.wk-file-upload--disabled { pointer-events: none }',
    'snackbar-host.css': 'snackbar actions have no disabled state',
    'navigation-scaffold.css': 'the menu toggle has no disabled state',
    'theme-editor.css': 'swatches have no disabled state',
  }

  it('the exemptions are still true', () => {
    for (const f of ['field', 'search', 'file-upload']) {
      expect(css(f)).toMatch(new RegExp(`\\.wk-${f}--disabled\\s*\\{[^}]*pointer-events:\\s*none`))
    }
  })

  it('no :active rule applies to a disabled control', () => {
    const offenders = all
      .filter((r) => /:active(?![\w-])/.test(r.selector) && !inReducedMotion(r) && !r.selector.includes('[data-wk-reduced-motion'))
      .filter((r) => !exempt[r.file] && !/disabled/.test(r.selector))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
  })

  it('checkbox and radio get M3 focus/pressed state layers and do not select their label on press', () => {
    for (const c of ['checkbox', 'radio']) {
      const s = css(c)
      expect(s).toContain(`.wk-${c}:has(.wk-${c}__input:focus-visible) .wk-${c}__control::before { opacity: var(--wk-state-focus); }`)
      expect(s).toContain(`.wk-${c}:not(.wk-${c}--disabled):active .wk-${c}__control::before { opacity: var(--wk-state-pressed); }`)
      expect(s).toMatch(new RegExp(`\\.wk-${c} \\{[^}]*user-select: none`))
    }
  })

  it('a disabled checked switch uses M3 disabled colours instead of a faded primary track', () => {
    const s = css('switch')
    expect(s).not.toMatch(/\.wk-switch--disabled \.wk-switch__track \{ opacity/)
    expect(s).toContain('.wk-switch--disabled.wk-switch--on .wk-switch__track')
  })
})

describe('icon slots', () => {
  const slot = css('icon-slot')

  it('icon-slot.css is imported first, before every component that relies on it', () => {
    const index = readFileSync(join(stylesDir, 'index.css'), 'utf8')
    expect(index.match(/@import '\.\/([\w-]+)\.css'/)?.[1]).toBe('icon-slot')
  })

  it.each([
    'wk-button__icon',
    'wk-button--icon .wk-button__label',
    'wk-chip__leading',
    'wk-chip__trailing',
    'wk-field__icon',
    'wk-fab__icon',
    'wk-menu__icon',
    'wk-list-item__leading',
    'wk-list-item__trailing',
    'wk-nav-item__icon',
    'wk-search__leading',
  ])('.%s sizes any nested SVG (wrapped icons included)', (cls) => {
    const sized = slot.match(/:where\(([^{]*?)\)\s*:where\(svg\)\s*\{[^}]*inline-size: var\(--wk-icon-size/)
    expect(sized?.[1]).toContain(`.${cls}`)
  })

  it('keeps an explicit SVG fill (stroke icon sets ship fill="none")', () => {
    expect(slot).toContain(':where(svg:not([fill]))')
    expect(slot).not.toMatch(/:where\(svg\)\s*\{[^}]*fill:/)
  })

  it('is zero-specificity so component and app rules always win', () => {
    for (const r of rules('icon-slot.css')) expect(r.selector.startsWith(':where(')).toBe(true)
  })

  it('every component element gets border-box sizing even without the .wk-app reset', () => {
    const base = readFileSync(fileURLToPath(new URL('../packages/core/src/styles/base.css', import.meta.url)), 'utf8')
    expect(base).toMatch(/:where\(\[class\^='wk-'\], \[class\*=' wk-'\]\)[^{]*\{[^}]*box-sizing: border-box/)
  })

  it('an empty button label (slot rendered only a comment) adds no flex gap', () => {
    expect(css('button')).toContain('.wk-button__label:empty { display: none; }')
  })
})

describe('fields', () => {
  const field = css('field')

  it('the label clips horizontally only, so descenders survive line-height: 1', () => {
    expect(field).toMatch(/\.wk-field__label \{[^}]*overflow: clip visible;/)
  })

  it('a focused error field is thicker than an unfocused one (filled and outlined)', () => {
    const errorOutline = all.find((r) => r.file === 'field.css' && r.selector === '.wk-field--error .wk-field__outline')
    expect(errorOutline?.body).not.toContain('border-width')
    const errorLine = all.find((r) => r.file === 'field.css' && r.selector === '.wk-field--filled.wk-field--error .wk-field__container::after')
    expect(errorLine?.body).not.toContain('block-size')
    expect(field).toMatch(/\.wk-field--focused \.wk-field__outline \{[^}]*border-width: 2px/)
  })

  it('the filled indicator draws no accent line at rest', () => {
    const rest = all.find((r) => r.file === 'field.css' && r.selector === '.wk-field--filled .wk-field__container::after')
    expect(rest?.body).not.toContain('box-shadow')
  })

  it('icons sit 12 px from the container edge (M3) and the outlined label moves into the notch', () => {
    expect(field).toMatch(/\.wk-field__container:has\(> \.wk-field__icon--leading\) \{[^}]*padding-inline-start: 12px/)
    expect(field).toContain('--_label-x')
  })

  it('select and combobox anchors are block-level so the field fills its width', () => {
    expect(css('listbox')).toContain('.wk-select .wk-popover-anchor { display: block; }')
    expect(css('combobox')).toContain('.wk-combobox .wk-popover-anchor { display: block; }')
  })

  it('the multi-select label is pinned above the chips instead of floating from the vertical centre', () => {
    expect(css('combobox')).toContain('.wk-combobox--has-chips .wk-field__label { inset-block-start: 28px; }')
  })
})

describe('misc fixes', () => {
  it('xl split buttons get the large inner corner radius (selector typo)', () => {
    expect(css('split-button')).toContain('.wk-split-button--xl .wk-split-button__main {')
    expect(css('split-button')).not.toContain('.wk-split-button--xl .wk-split-button .wk-split-button__main')
  })

  it('text buttons in a glass toolbar inherit the glass foreground, also when disabled', () => {
    const s = css('glass-toolbar')
    expect(s).toContain('.wk-glass-toolbar .wk-button--text { --_fg: currentColor; }')
    expect(s).toContain('color-mix(in oklab, currentColor 38%, transparent)')
  })

  it('the date/time picker toggle is a centred 40 px icon button with a 48 px target', () => {
    const s = css('date-picker')
    expect(s).toMatch(/\.wk-date-picker__toggle \{[^}]*margin: -8px/)
    expect(s).toMatch(/\.wk-date-picker__toggle::after \{[^}]*inset: -4px/)
  })

  it('mixed-corner groups use a finite pill radius (9999px next to 8px scaled the small corners to ~0)', () => {
    expect(css('button-group')).toContain('.wk-button-group--connected > .wk-button--round { --_radius: calc(var(--_h) / 2); }')
    expect(css('split-button')).toContain('.wk-split-button .wk-button--round { --_radius: calc(var(--_h) / 2); }')
  })
})

describe('narrow screens', () => {
  it('button groups never exceed their container: padding gives way first, then labels ellipsize', () => {
    const s = css('button-group')
    expect(s).toContain('.wk-button-group { max-inline-size: 100%; }')
    expect(s).toContain('--_gpx: min(var(--_px), 2.5vw + 4px)')
    expect(s).toMatch(/\.wk-button-group > \.wk-button:not\(\.wk-button--icon\) \{[^}]*flex-shrink: 1; min-inline-size: 0/)
    // the press-to-widen animation is based on the same (possibly reduced) padding
    expect(s).not.toMatch(/calc\(var\(--_px\) \* (1\.3|0\.7)\)/)
  })

  it('scroll regions shrink as flex/grid items instead of widening the page', () => {
    expect(css('chip-group')).toMatch(/\.wk-chip-group--scroll \{[^}]*min-inline-size: 0;/)
    expect(css('data-table')).toMatch(/\.wk-data-table__scroll \{[^}]*min-inline-size: 0;/)
  })

  it('library-owned native controls have hover, focus and pressed states', () => {
    expect(css('file-upload')).toContain('.wk-file-upload__button:active { box-shadow')
    expect(css('data-table')).toContain('.wk-data-table__card-sort select:focus-visible')
    expect(css('data-table')).toContain('.wk-data-table__card-dir:not(:disabled):active { box-shadow')
  })
})
