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
    // Except a `:hover` that also needs `[data-glass-hover]` in every selector of the rule: createGlassTouch
    // sets that only for a mouse or pen hover, so a tap cannot leave it behind, and pens and hybrid
    // laptops that fail `(hover: hover)` still get the hover (stability-audit row 71).
    const gated = (sel: string) => sel.split(',').every((part) => part.includes('[data-glass-hover]'))
    const offenders = all
      .filter((r) => r.selector.includes(':hover') && !inReducedMotion(r) && !gated(r.selector))
      .filter((r) => !r.context.some((c) => /\(hover:\s*hover\)/.test(c)))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
  })
})

describe('state styles — focus ring', () => {
  it('every :focus-visible outline is drawn from the focus-ring tokens (themes and dark glass restyle it in one place)', () => {
    // Deliberate exceptions: the glass field's clear button takes the field's accent; a sliding menu
    // shows focus with its indicator instead of an outline; and on a glass bar/rail/drawer the ring
    // is drawn on the item's own capsule, so the Material indicator ring is reset (`outline: none`).
    const allowed = new Set([
      '.wk-glass-field__clear:focus-visible',
      '.wk-menu--sliding .wk-menu__item:focus-visible',
      ':is(.wk-nav-bar--glass, .wk-nav-rail--glass, .wk-nav-drawer--glass) .wk-nav-item:focus-visible .wk-nav-item__indicator',
    ])
    const offenders = all
      .filter((r) => /:focus-visible/.test(r.selector) && !/:not\(:focus-visible\)/.test(r.selector) && /(^|;)\\s*outline\\s*:/.test(r.body))
      .filter((r) => !allowed.has(r.selector) && !/var\\(--wk-focus-ring-color\\)/.test(r.body))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
  })

  it('the ring token re-evaluates inside the dark scopes (declaration-time var() substitution would bake in the light primary)', () => {
    // `--wk-focus-ring-color: var(--wk-color-primary)` at :root computes to the LIGHT primary and
    // that value inherits everywhere: dark scopes only re-declare --wk-color-primary, which never
    // re-enters the already-substituted token (measured 2.71:1 against the dark surface — WCAG
    // 1.4.11 wants 3:1 for the focus indicator). base.css re-declares the token in both dark
    // scopes so the reference re-evaluates there (→ #b8c2ff, ≈9.7:1). Found live on a glass
    // button under theme:dark; verified live (11.20:1 after the fix).
    const base = readFileSync(join(stylesDir, '..', 'base.css'), 'utf8')
    expect(base).toMatch(/\[data-wk-theme='dark'\]\s*\{[^}]*--wk-focus-ring-color:\s*var\(--wk-color-primary\)/)
    expect(base).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-wk-theme='light'\]\)\s*\{[^}]*--wk-focus-ring-color:\s*var\(--wk-color-primary\)/)
  })
})

describe('state styles — completeness', () => {
  /** Split on top-level commas only (keeps `:is(a, b)` lists intact). */
  const splitTop = (sel: string): string[] => {
    const out: string[] = []
    let depth = 0
    let cur = ''
    for (const ch of sel) {
      if (ch === '(') depth++
      if (ch === ')') depth--
      if (ch === ',' && depth === 0) {
        out.push(cur)
        cur = ''
      } else cur += ch
    }
    return [...out, cur]
  }
  /** `.wk-block__element` classes of the compound that carries the state (modifiers stripped;
   *  an `:is()` list yields each of its members). */
  const targets = (selector: string, state: string): string[] => {
    const before = selector.slice(0, selector.indexOf(state)).trim()
    // Last compound: walk back to the last top-level combinator.
    let depth = 0
    let i = before.length - 1
    for (; i >= 0; i--) {
      const ch = before[i]!
      if (ch === ')') depth++
      if (ch === '(') depth--
      if (depth === 0 && /[\s>+~]/.test(ch)) break
    }
    const compound = before.slice(i + 1).replace(/:not\([^()]*\)/g, '')
    const list = compound.match(/^:is\((.*)\)$/)
    const parts = list ? splitTop(list[1]!) : [compound]
    return parts.flatMap((p) => p.trim().match(/^\.wk-[a-z0-9_-]+/)?.[0].replace(/--[a-z0-9-]+$/, '') ?? [])
  }
  const mentions = (selector: string, cls: string) => new RegExp(`\\${cls}(?![a-z0-9_]|-(?!-))`).test(selector)
  // Hover targets whose focus/pressed feedback lives on another element (or that cannot be focused
  // or pressed at all). Everything else that reacts to hover must react to focus and press too.
  const allow: Record<string, string> = {
    '.wk-glass-switch': 'focus on .wk-glass-switch__track; press is the JS --pressed modifier on the root',
    '.wk-field__container': 'the input inside is focused (:focus-within / --focused); fields are not pressable',
    '.wk-search__bar': 'hosts a text input like a field: pressing focuses it (--focused), no pressed layer',
    '.wk-data-table__row': 'rows are not focusable (row-click is a documented pointer shortcut; the real action lives in a focusable cell control), so there is no pressed or focus state; hover only aids reading across',
    '.wk-chip__remove': 'tabindex=-1 (keyboard users remove with Backspace/Delete on the chip); pressed is styled',
    '.wk-slider__thumb': 'press is the JS-driven --active modifier (pointerdown on the thumb, the same pattern as [data-pressed]); focus-visible and the value bubble are styled',
  }

  const hovered = () =>
    new Set(all.flatMap((r) => splitTop(r.selector).filter((p) => p.includes(':hover')).flatMap((p) => targets(p, ':hover'))))
  const gaps = (cls: string) => {
    const has = (re: RegExp) => all.some((r) => splitTop(r.selector).some((p) => mentions(p, cls) && re.test(p)))
    return [...(has(/:focus-visible|:focus-within|--focused/) ? [] : ['focus']), ...(has(/:active|\[data-pressed\]|--pressed/) ? [] : ['pressed'])]
  }

  it('every control that reacts to hover also has focus and pressed states', () => {
    // Parser sanity: members of :is() lists and modifier-only hovers are found.
    expect([...hovered()]).toEqual(expect.arrayContaining(['.wk-calendar__title', '.wk-calendar__arrow', '.wk-calendar__year', '.wk-button', '.wk-chip__remove']))
    expect(hovered().size).toBeGreaterThan(30)
    const missing = [...hovered()].filter((c) => !(c in allow)).flatMap((c) => gaps(c).map((g) => `${c}: ${g}`))
    expect(missing).toEqual([])
  })

  it('the allowlist has no stale or unneeded entries', () => {
    const h = hovered()
    expect(Object.keys(allow).filter((k) => !h.has(k) || gaps(k).length === 0)).toEqual([])
  })
})

describe('state styles — field actions', () => {
  it('trailing actions (clear, reveal) get the 12px M3 edge in outlined fields too', () => {
    // Outlined fields end with the <fieldset> outline, so a `:last-child` condition never matched.
    // The edge is the size variable `--_px-icon` (12 px at the default md size, M3).
    const rule = rules('field.css').find((r) => r.selector.includes('.wk-field__container:has(') && r.body.includes('padding-inline-end: var(--_px-icon-final)'))
    expect(rule?.selector).toContain('> .wk-field__action')
    expect(rule?.selector).not.toContain(':last-child')
    const base = rules('field.css').find((r) => r.selector === '.wk-field')?.body ?? ''
    expect(base).toMatch(/--_px-icon: 12px/)
    expect(base).toMatch(/--_icon: 24px/)
    expect(rules('field.css').find((r) => r.selector === '.wk-field__action svg')?.body).toContain('inline-size: var(--_icon)')
  })
})

describe('state styles — slider hover', () => {
  it('the thumb grows and shows the value bubble on hover (M3 handle growth), RTL mirrored', () => {
    const s = css('slider')
    expect(s).toContain('@media (hover: hover) {\n    .wk-slider__thumb:hover { inline-size: 6px; margin-inline-start: -3px; }')
    expect(s).toContain('.wk-slider__thumb:hover .wk-slider__bubble { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }')
    expect(s).toContain("[dir='rtl'] .wk-slider__thumb:hover .wk-slider__bubble { transform: translateX(50%) translateY(0) scale(1); }")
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
    'footer.css': 'footer links have no disabled state',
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
      // The radio's pressed layer also stays off for readonly (WRadio shares the toggle-class contract);
      // the checkbox has no readonly mode, so its :not() lists disabled only.
      const inactive = c === 'radio' ? '.wk-radio--disabled, .wk-radio--readonly' : '.wk-checkbox--disabled'
      expect(s).toContain(`.wk-${c}:not(${inactive}):active .wk-${c}__control::before { opacity: var(--wk-state-pressed); }`)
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
    'wk-glass-nav__icon',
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
    const errorLine = all.find((r) => r.file === 'field.css' && r.selector === ':is(.wk-field--filled, .wk-field--underlined).wk-field--error .wk-field__container::after')
    expect(errorLine?.body).not.toContain('block-size')
    expect(field).toMatch(/\.wk-field--focused \.wk-field__outline \{[^}]*border-width: 2px/)
    expect(errorLine?.body).toContain('background-color')
  })

  it('the filled indicator draws no accent line at rest', () => {
    const rest = all.find((r) => r.file === 'field.css' && r.selector === ':is(.wk-field--filled, .wk-field--underlined) .wk-field__container::after')
    expect(rest).toBeDefined()
    expect(rest?.body).not.toContain('box-shadow')
  })

  it('icons sit 12 px from the container edge (M3) and the outlined label moves into the notch', () => {
    expect(field).toMatch(/\.wk-field__container:has\(> \.wk-field__icon--leading\) \{[^}]*padding-inline-start: var\(--_px-icon-final\)/)
    expect(field).toMatch(/\.wk-field \{[^}]*--_px-icon: 12px/)
    expect(field).toContain('--_label-x')
  })

  it('select and combobox anchors are block-level so the field fills its width', () => {
    expect(css('listbox')).toContain('.wk-select .wk-popover-anchor { display: block; }')
    expect(css('combobox')).toContain('.wk-combobox .wk-popover-anchor { display: block; }')
  })

  it('the multi-select label is pinned above the chips instead of floating from the vertical centre', () => {
    // Half the field height (28 px at md), so it follows the size and the density.
    expect(css('combobox')).toContain('.wk-combobox--has-chips .wk-field__label { inset-block-start: calc(var(--_h-final) / 2); }')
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

  it('the date/time picker toggle is a centred icon button (40 px at md, follows the field size) with a 48 px target', () => {
    const s = css('date-picker')
    expect(s).toMatch(/\.wk-date-picker__toggle \{[^}]*inline-size: var\(--_action, 40px\)/)
    expect(s).toMatch(/\.wk-date-picker__toggle \{[^}]*margin: calc\(\(var\(--_icon, 24px\) - var\(--_action, 40px\)\) \/ 2\)/)
    expect(s).toMatch(/\.wk-date-picker__toggle::after \{[^}]*inset: min\(0px, calc\(\(var\(--_action, 40px\) - var\(--wk-target-min\)\) \/ 2\)\)/)
  })

  it('mixed-corner groups use a finite pill radius (9999px next to 8px scaled the small corners to ~0)', () => {
    expect(css('button-group')).toContain('.wk-button-group--connected > .wk-button--round { --_radius: calc(var(--_h-final) / 2); }')
    // WButton's own pill is finite, so split buttons inherit it (see also 'shape morphs')
    expect(css('button')).toMatch(/\.wk-button \{[^}]*--_radius: calc\(var\(--_h-final\) \/ 2\);/)
  })
})

describe('shape morphs', () => {
  /** Classes whose own rule animates border-radius. */
  const animated = new Set(
    all
      .filter((r) => /transition[^;]*border-radius/.test(r.body))
      .flatMap((r) => r.selector.split(',').map((part) => part.trim().match(/\.wk-[\w-]+(?=[^.]*$)/)?.[0] ?? ''))
      .filter(Boolean),
  )
  it('finds the animated shapes (sanity)', () => {
    expect([...animated]).toEqual(expect.arrayContaining(['.wk-button', '.wk-fab', '.wk-pagination__button', '.wk-search__bar']))
  })
  it('animated radii are finite: 9999px is interpolated numerically, so a spring overshoots it below 0 (sharp corners) and the visible morph collapses into one frame', () => {
    const offenders = all
      .filter((r) => r.selector.split(',').some((part) => {
        const subject = part.trim().match(/\.wk-[\w-]+(?=[^.]*$)/)?.[0]
        return subject != null && animated.has(subject)
      }))
      .filter((r) => /(?:border(?:-[\w-]+)?-radius|--_radius[\w-]*|--_inner)\s*:\s*[^;]*(?:--wk-radius-full|9999px)/.test(r.body))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
  })
  it('a radius a state sets (open, selected, current, pressed, expanded, hovered…) is finite, whatever the subject class: WFabMenu set 9999px on `.wk-fab-menu__fab`, which is a `.wk-fab` (an animated shape) the rule above cannot see', () => {
    const state = /--(open|active|selected|checked|expanded|pressed|current|dragging|lifted|extended|collapsed|focused|on)\b|\[data-pressed|\[aria-(expanded|pressed|checked|selected|current)|:hover|:active|:focus|:checked|\[open\]|\[data-state/
    const offenders = all
      .filter((r) => state.test(r.selector))
      .filter((r) => /(?:border(?:-[\w-]+)?-radius|--_radius[\w-]*|--_inner)\s*:\s*[^;]*(?:--wk-radius-full|9999px)/.test(r.body))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(offenders).toEqual([])
    // The FAB menu's open FAB: round by half its size, pressed a little tighter.
    expect(css('fab-menu')).toMatch(/\.wk-fab-menu--open \.wk-fab-menu__fab \{[^}]*--_radius: calc\(var\(--_size\) \/ 2\);[^}]*--_radius-pressed: calc\(var\(--_size\) \* 0\.36\);/)
  })
})

describe('touch', () => {
  it('gesture surfaces never block pinch-zoom (WCAG 1.4.4): pan-y/none become `pan-y pinch-zoom`/`pinch-zoom`', () => {
    const offenders = all
      .flatMap((r) => [...r.body.matchAll(/touch-action\s*:\s*([^;]+)/g)].map((m) => ({ r, value: m[1]!.trim() })))
      .filter(({ value }) => !/^(auto|manipulation)$/.test(value) && !value.includes('pinch-zoom'))
      .map(({ r, value }) => `${r.file}: ${r.selector} { touch-action: ${value} }`)
    expect(offenders).toEqual([])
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
    expect(css('file-upload')).toContain('.wk-file-upload__button:not(:disabled):active { box-shadow')
    expect(css('data-table')).toContain('.wk-data-table__card-sort select:focus-visible')
    expect(css('data-table')).toContain('.wk-data-table__card-dir:not(:disabled):active { box-shadow')
  })
})

describe('forced colors — state-as-background parts keep their state perceivable', () => {
  const prefs = (): string => {
    // preferences.css lives one directory up from the components (the shared layer)
    return readFileSync(join(stylesDir, '../preferences.css'), 'utf8')
  }

  it('the MATERIAL nav\u2019s selection pill opts out and paints Highlight (as the glass nav\u2019s pill does)', () => {
    const p = prefs()
    expect(p).toMatch(/\.wk-nav-item__indicator::before \{\s*forced-color-adjust: none;\s*background-color: transparent;\s*\}/)
    expect(p).toMatch(/\.wk-nav-item--active \.wk-nav-item__indicator::before \{\s*background-color: Highlight;\s*\}/)
    expect(p).toMatch(/\.wk-nav-items__divider \{\s*background-color: CanvasText;\s*\}/)
    // the glass engine's pill keeps its own pin (the pair must not drift apart)
    expect(p).toMatch(/\.wk-glass-nav__pill \{\s*background-color: Highlight;\s*\}/)
  })
})
