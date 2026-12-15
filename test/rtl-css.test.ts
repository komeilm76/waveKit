/**
 * RTL guards for the framework-neutral component CSS. Every component must mirror in
 * `dir="rtl"`, so inline-axis geometry is written with logical properties. Physical left/right is
 * only allowed where it is deliberate and handled — listed below with the reason — so a new
 * physical rule can't slip in unnoticed (the 2026-12 RTL audit found four asymmetric `padding`
 * shorthands that shifted list rows, listbox options, snackbars and dialog headers by 4–8 px).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const stylesDir = fileURLToPath(new URL('../packages/core/src/styles/components', import.meta.url))
const files = readdirSync(stylesDir).filter((f) => f.endsWith('.css'))
/** `file: [line contents…]` pairs, comments stripped. */
const lines = files.flatMap((f) =>
  readFileSync(join(stylesDir, f), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ''))
    .split('\n')
    .map((text, i) => ({ where: `${f}:${i + 1}`, file: f, text: text.trim() })),
)

/** Deliberately physical, with the reason. */
const ALLOWED: Record<string, RegExp[]> = {
  // the clock face is a picture of a clock — its numbers never mirror (as on a wall clock)
  'time-picker.css': [/left: calc\(50% - 1px\)/, /left: -23px/, /margin: -24px 0 0 -24px/],
  // indicator geometry is measured in JS from offsetLeft/offsetWidth (physical on both sides)
  'tabs.css': [/^left: var\(--_l\)/, /^right: var\(--_r\)/],
  // the lens is translated by a physical x measured from offsetLeft (correct in both directions)
  'glass-tabs.css': [/^left: 0;/],
  // the nav pill/lens/shadow are translated by physical px measured from the frame (correct in
  // both directions); the anchor stays physical so the transform math is direction-independent
  'glass-nav.css': [/^left: 0;/],
}
/** Split a CSS value on top-level whitespace (spaces inside `calc(…)` etc. don't count). */
function tokens(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of value) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (/\s/.test(ch) && depth === 0) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}
const allowed = (file: string, text: string) => (ALLOWED[file] ?? []).some((re) => re.test(text))

describe('component CSS mirrors in RTL', () => {
  it('no asymmetric four-value padding/margin/inset shorthand (start ≠ end would not flip)', () => {
    const bad = lines.filter(({ file, text }) => {
      const m = /^(padding|margin|inset|scroll-padding|scroll-margin)\s*:\s*([^;!]+)/.exec(text)
      if (!m) return false
      const v = tokens(m[2]!.trim())
      return v.length === 4 && v[1] !== v[3] && !allowed(file, text)
    })
    expect(bad.map((l) => `${l.where}  ${l.text}`)).toEqual([])
  })

  it('no physical margin/padding/border-left|right or left/right offsets', () => {
    const bad = lines.filter(
      ({ file, text }) =>
        /(^|[\s;{])((margin|padding|border)-(left|right)|left|right)\s*:/.test(text) && !/:dir\(rtl\)|\[dir=/.test(text) && !allowed(file, text),
    )
    expect(bad.map((l) => `${l.where}  ${l.text}`)).toEqual([])
  })

  it('no physical text-align / float', () => {
    // allowed only inside an explicit per-direction rule (inputs: see field.css)
    const bad = lines.filter(({ text }) => /(text-align|float)\s*:\s*(left|right)\b/.test(text) && !/:dir\((ltr|rtl)\)/.test(text))
    expect(bad.map((l) => `${l.where}  ${l.text}`)).toEqual([])
  })

  it('text inputs use dir="auto"-style bidi (plaintext) with page-direction alignment', () => {
    for (const [f, cls] of [['field.css', 'wk-field__input'], ['search.css', 'wk-search__input'], ['glass-field.css', 'wk-glass-field__input']] as const) {
      const css = readFileSync(join(stylesDir, f), 'utf8')
      expect(css, f).toContain(`.${cls} { unicode-bidi: plaintext; }`)
      expect(css, f).toContain(`.${cls}:where(:dir(rtl)) { text-align: right; }`)
      expect(css, f).toContain(`.${cls}:where(:dir(ltr)) { text-align: left; }`)
    }
  })

  it('horizontal slide transitions have an RTL counterpart in the same file', () => {
    // a panel that slides in from the right for "next" must slide in from the left in RTL
    const slides = ['tabs.css', 'stepper.css', 'calendar.css']
    for (const f of slides) {
      const css = readFileSync(join(stylesDir, f), 'utf8')
      const enter = [...css.matchAll(/\.([\w-]+-(?:forward|next)-enter-from)(?!:dir)/g)].map((m) => m[1]!)
      expect(enter.length, f).toBeGreaterThan(0)
      for (const cls of enter) expect(css, `${f} ${cls}`).toContain(`.${cls}:dir(rtl)`)
    }
  })
})
