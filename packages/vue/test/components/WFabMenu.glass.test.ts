/**
 * The Liquid Glass FAB menu: a glass FAB whose actions bud off it as drops of clear glass and flow
 * out into capsules (WFabMenu/drops.ts), and the radius rule that fixed the FAB menu's corners.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive } from 'vue'
import WFab from '../../src/components/WFab/WFab.vue'
import WFabMenu from '../../src/components/WFabMenu/WFabMenu.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import { DROP_RISE, DROP_SINK, RISE_STAGGER, dropFrame } from '../../src/components/WFabMenu/drops.ts'
import { setMedia } from '../helpers.ts'

const ITEM = { w: 180, h: 56 }
const items = [
  { value: 'doc', label: 'Document' },
  { value: 'sheet', label: 'Spreadsheet' },
  { value: 'off', label: 'Slides', disabled: true },
]
const mounted: VueWrapper[] = []
const restore: Array<() => void> = []
function patch<T extends object, K extends keyof T>(obj: T, key: K, desc: PropertyDescriptor) {
  const prev = Object.getOwnPropertyDescriptor(obj, key)
  Object.defineProperty(obj, key, { configurable: true, ...desc })
  restore.push(() => (prev ? Object.defineProperty(obj, key, prev) : delete (obj as Record<PropertyKey, unknown>)[key as PropertyKey]))
}
const css = (name: string) => readFileSync(join(__dirname, `../../../core/src/styles/components/${name}.css`), 'utf8')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  // The actions are 180 × 56; everything else is laid out at 0 × 0 as jsdom does.
  const size = (el: Element, k: 'w' | 'h') => (el.classList.contains('wk-fab-menu__item') ? ITEM[k] : 0)
  patch(HTMLElement.prototype, 'offsetWidth', { get(this: HTMLElement) { return size(this, 'w') } })
  patch(HTMLElement.prototype, 'offsetHeight', { get(this: HTMLElement) { return size(this, 'h') } })
})
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  restore.splice(0).reverse().forEach((r) => r())
  document.body.innerHTML = ''
  setMedia('(prefers-reduced-motion: reduce)', false)
  vi.useRealTimers()
})

function mountMenu(props: Record<string, unknown> = {}) {
  const events: string[] = []
  const w = mount(WFabMenu, {
    props: { label: 'Create', items, glass: true, onOpened: () => events.push('opened'), onClosed: () => events.push('closed'), ...props },
    attachTo: document.body,
  })
  mounted.push(w)
  const fab = () => w.find<HTMLButtonElement>('.wk-fab')
  const actions = (): HTMLElement[] => w.findAll<HTMLButtonElement>('.wk-fab-menu__item').map((b) => b.element)
  return { w, fab, actions, events }
}
/** Run `ms` of frames (16 ms each). */
async function frames(ms: number) {
  for (let t = 0; t < ms; t += 16) vi.advanceTimersByTime(16)
  await nextTick()
}
/** The drop's inset from the start edge (px), read back from the content's clip. */
function inset(el: HTMLElement) {
  const clip = el.querySelector<HTMLElement>('.wk-fab-menu__content')!.style.clipPath
  const m = /inset\(([-\d.]+)px ([-\d.]+)px ([-\d.]+)px ([-\d.]+)px round ([-\d.]+)px\)/.exec(clip)
  return m ? { t: +m[1]!, r: +m[2]!, b: +m[3]!, l: +m[4]!, round: +m[5]! } : null
}

describe('dropFrame: one action as a drop of glass', () => {
  const ps = Array.from({ length: 241 }, (_, i) => -0.1 + (i / 240) * 1.25) // −0.1 … 1.15 (the bob)
  it('its corners are always half its shorter side: round, then a capsule, never a radius that jumps', () => {
    let prev: number | null = null
    for (const p of ps) {
      const f = dropFrame(p, ITEM.w, ITEM.h)
      expect(f.radius).toBeCloseTo(Math.min(f.width, f.height) / 2, 9)
      expect(f.radius).toBeLessThanOrEqual(ITEM.h / 2 + 1e-9)
      expect(f.radius).toBeGreaterThan(0)
      if (prev !== null) expect(Math.abs(f.radius - prev)).toBeLessThan(0.6) // ≈ 0.005 of p per sample
      prev = f.radius
    }
  })
  it('starts as a round drop a little narrower than tall at speed, and ends as the full capsule', () => {
    const start = dropFrame(0, ITEM.w, ITEM.h)
    // Half size, round: the bud's size is in the cut (a scale() would square the refraction's corners).
    expect(start.width).toBe(ITEM.h / 2)
    expect(start.height).toBe(ITEM.h / 2)
    expect(start.radius).toBe(ITEM.h / 4)
    expect(start.fade).toBe(0)
    expect(start.scale).toBe(0.5)
    const fast = dropFrame(0.3, ITEM.w, ITEM.h)
    expect(fast.width).toBeLessThan(fast.height) // taller than wide while it moves fastest
    expect(fast.width).toBeGreaterThanOrEqual(fast.height * 0.84 - 1e-9) // at most 16 % narrower
    const end = dropFrame(1, ITEM.w, ITEM.h)
    expect(end).toMatchObject({ width: ITEM.w, height: ITEM.h, radius: ITEM.h / 2, y: 0, scale: 1, fade: 1, landed: 1 })
    expect(end.content).toEqual({ opacity: 1, blur: 0 })
  })
  it('the width only grows on the way out (it flows out of the FAB, never in and out again) once the pinch is over', () => {
    let prev = 0
    for (let p = 0.6; p <= 1.15; p += 0.005) {
      const f = dropFrame(p, ITEM.w, ITEM.h)
      expect(f.width).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = f.width
    }
  })
  it('past its place (the spring overshoot) the whole action bobs up: the shape never stretches', () => {
    const f = dropFrame(1.04, ITEM.w, ITEM.h)
    expect(f.y).toBeLessThan(0)
    expect(f.y).toBeCloseTo(-0.04 * 0.55 * ITEM.h, 9)
    expect(f).toMatchObject({ width: ITEM.w, height: ITEM.h, scale: 1, radius: ITEM.h / 2 })
  })
  it('the drop grows from half size: its height never shrinks on the way out', () => {
    let prev = 0
    for (let p = 0; p <= 1.15; p += 0.005) {
      const f = dropFrame(p, ITEM.w, ITEM.h)
      expect(f.height).toBeGreaterThanOrEqual(prev - 1e-9)
      expect(f.height).toBeCloseTo(ITEM.h * f.scale, 9)
      prev = f.height
    }
  })
  it('the content comes into focus inside the drop once it is half out; the shadow as the capsule fills', () => {
    expect(dropFrame(0.45, ITEM.w, ITEM.h).content.opacity).toBe(0)
    expect(dropFrame(0.75, ITEM.w, ITEM.h).landed).toBe(0)
    expect(dropFrame(0.5, ITEM.w, ITEM.h).content.blur).toBeGreaterThan(0)
    for (const p of ps) {
      const f = dropFrame(p, ITEM.w, ITEM.h)
      for (const v of [f.fade, f.landed, f.content.opacity]) expect(v >= 0 && v <= 1).toBe(true)
      expect(f.landed).toBeLessThanOrEqual(f.fade) // the shadow never shows without its glass
    }
  })
  it('refracts only as the whole capsule (Chromium rounds a backdrop filter by its own element only, never by the lens cut)', () => {
    for (const p of ps) {
      const f = dropFrame(p, ITEM.w, ITEM.h)
      expect(f.lensed >= 0 && f.lensed <= 1).toBe(true)
      if (f.lensed > 0) expect([f.width, f.height]).toEqual([ITEM.w, ITEM.h])
    }
    expect(dropFrame(0.92, ITEM.w, ITEM.h).lensed).toBe(0)
    expect(dropFrame(1, ITEM.w, ITEM.h).lensed).toBe(1)
    // From 0.92 the drop is already the whole capsule.
    expect(dropFrame(0.92, ITEM.w, ITEM.h)).toMatchObject({ width: ITEM.w, height: ITEM.h })
  })
  it('a narrow action (no wider than tall) is a circle throughout', () => {
    for (const p of ps) {
      const f = dropFrame(p, 56, 56)
      expect(f.width).toBeLessThanOrEqual(56)
      expect(f.radius).toBeCloseTo(f.width / 2, 9)
    }
  })
  it('rises on an underdamped spring (a small bob) and sinks critically damped, quicker', () => {
    const zeta = (c: { stiffness: number; damping: number; mass?: number }) => c.damping / (2 * Math.sqrt(c.stiffness * (c.mass ?? 1)))
    expect(zeta(DROP_RISE)).toBeCloseTo(0.78, 6)
    expect(zeta(DROP_SINK)).toBeCloseTo(1, 6)
    expect(DROP_SINK.stiffness).toBeGreaterThan(DROP_RISE.stiffness)
  })
})

describe('WFabMenu glass', () => {
  it('renders a glass FAB and a capsule of glass behind every action, content above it', () => {
    const { w, actions } = mountMenu()
    expect(w.classes()).toContain('wk-fab-menu--glass')
    expect(w.find('.wk-fab').classes()).toContain('wk-fab--glass')
    expect(w.find('.wk-fab > .wk-glass-layer').exists()).toBe(true)
    for (const a of actions()) {
      expect(a.classList.contains('wk-fab-menu__item--glass')).toBe(true)
      expect(a.querySelector(':scope > .wk-glass.wk-glass-layer.wk-glass-layer--thin')).not.toBeNull()
      expect(a.querySelector(':scope > .wk-fab-menu__drop[aria-hidden="true"]')).not.toBeNull()
      expect(a.querySelector(':scope > .wk-fab-menu__content')!.textContent).toBeTruthy()
    }
    // Dark glass: white content.
    const dark = mountMenu({ glass: 'dark' })
    expect(dark.actions().every((a) => a.classList.contains('wk-fab-menu__item--glass-dark'))).toBe(true)
  })
  it('follows the site-wide setting, and :glass="false" opts out', async () => {
    const state = reactive({ glass: true as boolean, local: undefined as boolean | undefined })
    const w = mount(
      defineComponent({ setup: () => () => h(WThemeProvider, { glass: state.glass }, () => [h(WFabMenu, { items, glass: state.local }), h(WFab, { 'aria-label': 'Add' })]) }),
      { attachTo: document.body },
    )
    mounted.push(w)
    // The menu's FAB, its three actions and the lone FAB.
    expect(w.findAll('.wk-glass-layer')).toHaveLength(5)
    state.local = false
    await nextTick()
    expect(w.findAll('.wk-glass-layer')).toHaveLength(1)
    expect(w.find('.wk-fab-menu').classes()).not.toContain('wk-fab-menu--glass')
    state.glass = false
    state.local = undefined
    await nextTick()
    expect(w.findAll('.wk-glass')).toHaveLength(0)
  })
  it('opening: closest action first, each a round drop that flows out into its capsule; then the styles go and `opened` fires', async () => {
    const { fab, actions, events } = mountMenu()
    await fab().trigger('click')
    await nextTick()
    const [a0, a1, a2] = actions() as [HTMLElement, HTMLElement, HTMLElement]
    // First frame: every action is a round, invisible drop held at the FAB's edge (the inline end).
    for (const a of [a0, a1, a2]) {
      expect(a.style.getPropertyValue('--_cut-l')).toBe(`${ITEM.w - ITEM.h / 2}px`) // its shadow follows it
      expect(a.style.getPropertyValue('--_cut-t')).toBe(`${ITEM.h / 2}px`)
      expect(a.style.getPropertyValue('--_cut-round')).toBe(`${ITEM.h / 4}px`)
      expect(a.style.getPropertyValue('--_fade')).toBe('0')
      expect(a.style.insetBlockStart).toBe('30.8px') // an offset: never a transform
      expect(a.style.transform).toBe('')
      expect(inset(a)).toEqual({ t: ITEM.h / 2, r: 0, b: 0, l: ITEM.w - ITEM.h / 2, round: ITEM.h / 4 })
      // The frosted drop has the same box and corners, its own; no refraction yet.
      const drop = a.querySelector<HTMLElement>('.wk-fab-menu__drop')!
      expect([drop.style.inset, drop.style.borderRadius]).toEqual([`${ITEM.h / 2}px 0px 0px ${ITEM.w - ITEM.h / 2}px`, `${ITEM.h / 4}px`])
      expect(a.style.getPropertyValue('--_lensed')).toBe('0')
    }
    await frames(64)
    expect(Number(a0.style.getPropertyValue('--_fade'))).toBeGreaterThan(0)
    expect(Number(a2.style.getPropertyValue('--_fade'))).toBe(0) // still waiting its turn (2 × 45 ms)
    // Sample the radius as it goes: always half the drop's height (the drop never exceeds it).
    for (let i = 0; i < 30; i++) {
      await frames(16)
      for (const a of [a0, a1, a2]) {
        const c = inset(a)
        if (!c) continue
        expect(c.round).toBeCloseTo(Math.min(ITEM.w - c.l, ITEM.h - c.t) / 2, 1)
        expect(c.b).toBe(0) // held at the end-bottom corner
        expect(a.style.transform).toBe('')
      }
    }
    await frames(1200)
    expect(events).toEqual(['opened'])
    for (const a of [a0, a1, a2]) {
      expect(a.style.insetBlockStart).toBe('')
      expect(a.style.getPropertyValue('--_fade')).toBe('')
      expect(a.style.getPropertyValue('--_cut-l')).toBe('')
      expect(a.style.getPropertyValue('--_lensed')).toBe('')
      expect(a.querySelector<HTMLElement>('.wk-fab-menu__drop')!.style.inset).toBe('')
      expect(a.querySelector<HTMLElement>('.wk-fab-menu__content')!.style.clipPath).toBe('')
    }
    expect(RISE_STAGGER).toBe(0.045)
  })
  it('closing: farthest first, the hidden list stays on screen (settling) until the drops are in, then `closed`', async () => {
    const { w, fab, actions, events } = mountMenu()
    await fab().trigger('click')
    await frames(1500)
    await fab().trigger('click')
    const list = w.find('.wk-fab-menu__list')
    // The same render that hides the list keeps it shown.
    expect(list.attributes('hidden')).toBeDefined()
    expect(list.classes()).toContain('wk-fab-menu__list--settling')
    await frames(32)
    const [a0, , a2] = actions() as [HTMLElement, HTMLElement, HTMLElement]
    // The farthest has started sinking (moved down), the closest waits its turn (2 × 30 ms).
    const y = (a: HTMLElement) => parseFloat(a.style.insetBlockStart)
    expect(y(a2)).toBeGreaterThan(0)
    expect(y(a0)).toBe(0)
    await frames(1200)
    expect(events).toEqual(['opened', 'closed'])
    expect(list.classes()).not.toContain('wk-fab-menu__list--settling')
    // Left invisible (faded out) under the hidden list until the next opening.
    expect(Number(a0.style.getPropertyValue('--_fade'))).toBeLessThan(0.05)
  })
  it('reopening mid-close continues from where every action is (no restart from a bud) and supersedes `closed`', async () => {
    const { fab, actions, events } = mountMenu()
    await fab().trigger('click')
    await frames(1500)
    await fab().trigger('click')
    await frames(80)
    const a0 = actions()[0]!
    const before = Number(a0.style.getPropertyValue('--_fade'))
    expect(before).toBeGreaterThan(0.2)
    await fab().trigger('click')
    await nextTick()
    expect(Number(a0.style.getPropertyValue('--_fade'))).toBeCloseTo(before, 2)
    await frames(1500)
    expect(events).toEqual(['opened', 'opened'])
  })
  it('reduced motion: a 150 ms fade, nothing moves or is cut out', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    const { fab, actions, events } = mountMenu()
    await fab().trigger('click')
    await frames(48)
    const a0 = actions()[0]!
    expect(a0.style.insetBlockStart).toBe('')
    expect(a0.querySelector<HTMLElement>('.wk-fab-menu__content')!.style.clipPath).toBe('')
    const mid = Number(a0.style.getPropertyValue('--_fade'))
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    await frames(400)
    expect(events).toEqual(['opened'])
  })
  it('turning glass off mid-motion lets go of every inline style; unmounting stops the frames', async () => {
    const { w, fab, actions } = mountMenu()
    await fab().trigger('click')
    await frames(80)
    await w.setProps({ glass: false })
    for (const a of actions()) {
      expect(a.style.insetBlockStart).toBe('')
      expect(a.style.getPropertyValue('--_fade')).toBe('')
    }
    await fab().trigger('click')
    await fab().trigger('click')
    await frames(48)
    w.unmount()
    mounted.splice(mounted.indexOf(w), 1)
    expect(() => vi.advanceTimersByTime(500)).not.toThrow()
  })
  it('an action chosen while it rises still closes the menu once (the list takes no clicks folding back)', async () => {
    const selected: unknown[] = []
    const { fab, actions } = mountMenu({ onSelect: (v: unknown) => selected.push(v) })
    await fab().trigger('click')
    await frames(160)
    actions()[0]!.click()
    actions()[0]!.click()
    await nextTick()
    expect(selected).toEqual(['doc'])
    expect(fab().attributes('aria-expanded')).toBe('false')
  })
})

describe('glass FAB menu styles', () => {
  const s = css('fab-menu')
  it('a glass action paints no background or shadow of its own, isolates its glass, and is moved by script only', () => {
    expect(s).toMatch(/\.wk-fab-menu__item--glass \{[^}]*position: relative;[^}]*isolation: isolate;[^}]*background: none;[^}]*box-shadow: none;[^}]*transform: none;[^}]*opacity: 1;[^}]*transition: none;/)
  })
  it('fades by --_fade on the painted layers (never an opacity on an ancestor of the refraction layer); the refraction only on the whole capsule, a frosted drop before', () => {
    expect(s).toContain('.wk-fab-menu__item--glass > .wk-fab-menu__content { opacity: var(--_fade, 1); }')
    expect(s).toMatch(/\.wk-fab-menu__item--glass > \.wk-glass > \.wk-glass__lens > \.wk-glass__backdrop,\s*\.wk-fab-menu__item--glass > \.wk-glass:not\(\.wk-glass--layered\) \{ opacity: calc\(var\(--_fade, 1\) \* var\(--_lensed, 1\)\); \}/)
    expect(s).toMatch(/\.wk-fab-menu__drop \{[^}]*position: absolute;[^}]*z-index: -1;[^}]*backdrop-filter: blur\(5px\) saturate\(160%\);[^}]*opacity: calc\(var\(--_fade, 1\) \* \(1 - var\(--_lensed, 1\)\)\);/)
    expect(s).toContain('.wk-fab-menu__item--glass-dark > .wk-fab-menu__drop { background-color: var(--wk-glass-dark-thin); }')
    expect(s).toMatch(/@media \(prefers-reduced-transparency: reduce\) \{[^@]*\.wk-fab-menu__drop \{[^}]*backdrop-filter: none;[^}]*background-color: var\(--wk-color-surface-container-high\);/)
    expect(s).toContain('.wk-fab-menu__item--glass > .wk-glass > .wk-glass__rim { filter: opacity(var(--_fade, 1)); }')
    expect(s).toMatch(/\.wk-fab-menu__item--glass > \.wk-glass\.wk-glass-layer::after \{[^}]*inset-inline: var\(--_cut-l, 0px\) var\(--_cut-r, 0px\);[^}]*border-radius: var\(--_cut-round, inherit\);[^}]*opacity: calc\(\(0\.35 \+ 0\.65 \* var\(--_landed, 1\)\) \* var\(--_fade, 1\)\);/)
    expect(s).toContain('.wk-fab-menu__item--glass:dir(rtl) > .wk-glass.wk-glass-layer::after { inset-inline: var(--_cut-r, 0px) var(--_cut-l, 0px); }')
    // A disabled action dims its glass layer and content, not the button.
    expect(s).toContain(".wk-fab-menu__item--glass[aria-disabled='true'] { opacity: 1; }")
  })
  it('the hidden list stays on screen while the drops sink back, and takes no clicks', () => {
    expect(s).toContain('.wk-fab-menu--glass > .wk-fab-menu__list--settling[hidden] { visibility: visible; }')
    expect(s).toMatch(/\.wk-fab-menu__list\[hidden\] \.wk-fab-menu__item \{ pointer-events: none; \}/)
  })
  it('the glass FAB is a circle (or capsule) at rest, pressed and open: its glass maps are built for one radius', () => {
    const fab = css('fab')
    expect(fab).toMatch(/\.wk-fab--glass \{[^}]*--_radius: calc\(var\(--_size-final\) \/ 2\);[^}]*--_radius-pressed: calc\(var\(--_size-final\) \/ 2\);/)
    expect(s).toContain('.wk-fab-menu--open .wk-fab-menu__fab.wk-fab--glass { --_radius-pressed: calc(var(--_size) / 2); }')
  })
})
