/**
 * The iOS 26 glass menu presentation: the menu opens over its button, morphs out of the button's
 * own shape, hides the button while it is up, and folds back into it on dismissal.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SpringSimulation } from '@wavekit/core'
import { createGlassMorph, cornerRadius, DROP_LEAN, DROP_OPEN, DROP_TILT, dropFrame, dropTilt, LANDED_AT, sampleCurve, type DropGeometry } from '../../src/components/WMenu/morph.ts'
import { setMedia } from '../helpers.ts'

const items = [
  { value: 'copy', label: 'Copy' },
  { value: 'share', label: 'Share' },
  { value: 'more', label: 'More', children: [{ value: 'a', label: 'A' }] },
]
/** The button: 100 × 40 at (24, 24), a 20 px capsule. The open menu: 180 × 270. */
const BUTTON = { left: 24, top: 24, width: 100, height: 40 }
const MENU = { w: 180, h: 270 }
const mounted: VueWrapper[] = []
/** Test-utils stubs <Transition> by default: the morph lives in its hooks. */
const real = { stubs: { transition: false } }
const restore: Array<() => void> = []

function rect(r: { left: number; top: number; width: number; height: number }): DOMRect {
  return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => ({}) } as DOMRect
}
function patch<T extends object, K extends keyof T>(obj: T, key: K, desc: PropertyDescriptor) {
  const prev = Object.getOwnPropertyDescriptor(obj, key)
  Object.defineProperty(obj, key, { configurable: true, ...desc })
  restore.push(() => (prev ? Object.defineProperty(obj, key, prev) : delete (obj as Record<PropertyKey, unknown>)[key as PropertyKey]))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  // Surfaces (menus) have a size; everything else is laid out at 0 × 0 like jsdom does.
  const size = (el: Element, k: 'w' | 'h') => (el.classList.contains('wk-menu') && !el.classList.contains('wk-menu--submenu') ? MENU[k] : 0)
  patch(HTMLElement.prototype, 'offsetWidth', { get(this: HTMLElement) { return size(this, 'w') } })
  patch(HTMLElement.prototype, 'offsetHeight', { get(this: HTMLElement) { return size(this, 'h') } })
  patch(window, 'innerWidth', { value: 390 })
  patch(window, 'innerHeight', { value: 700 })
})
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  restore.splice(0).reverse().forEach((r) => r())
  document.body.innerHTML = ''
  setMedia('(prefers-reduced-motion: reduce)', false)
  vi.useRealTimers()
})

type ActivatorProps = { props: Record<string, unknown> }
function mountMenu(props: Record<string, unknown> = {}, button = BUTTON) {
  const open = ref(false)
  const Host = defineComponent({
    setup: () => () =>
      h(
        WMenu,
        { items, label: 'Actions', glass: true, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), ...props },
        {
          activator: ({ props: p }: ActivatorProps) =>
            h('button', { ...p, id: 'trigger', style: { borderRadius: '20px' } }, 'Actions'),
        },
      ),
  })
  const w = mount(Host, { attachTo: document.body, global: real })
  mounted.push(w)
  const trigger = document.getElementById('trigger')!
  trigger.getBoundingClientRect = () => rect(button)
  return { w, open, trigger }
}
function mountMenuOpen(open: { value: boolean }) {
  const Host = defineComponent({
    setup: () => () =>
      h(WMenu, { items, glass: true, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, {
        activator: ({ props: p }: ActivatorProps) =>
          h('button', { ...p, id: 'trigger', ref: (el: unknown) => el && ((el as HTMLElement).getBoundingClientRect = () => rect(BUTTON)) }, 'Actions'),
      }),
  })
  mounted.push(mount(Host, { attachTo: document.body, global: real }))
}
const surface = () => document.querySelector<HTMLElement>('.wk-menu:not(.wk-menu--submenu)')
const glass = () => surface()!.querySelector<HTMLElement>('.wk-menu__glass')!
const rim = () => surface()!.querySelector<HTMLElement>('.wk-menu__rim')!
const list = () => surface()!.querySelector<HTMLElement>('.wk-menu__list')!
/** Inset values of the glass clip, [top, right, bottom, left, radius]. */
function clip(): number[] {
  const m = glass().style.clipPath.match(/inset\((.*) round (.*)px\)/)
  if (!m) return []
  const v = m[1]!.split(' ').map((s) => parseFloat(s))
  return [v[0]!, v[1] ?? v[0]!, v[2] ?? v[0]!, v[3] ?? v[1] ?? v[0]!, parseFloat(m[2]!)]
}
async function openMenu(trigger: HTMLElement) {
  trigger.click()
  await nextTick()
  await nextTick()
}
const frames = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('WMenu glass — iOS 26 morph', () => {
  it('opens over its button: the top-start corners meet (no gap below the button)', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    expect(surface()!.style.left).toBe('24px')
    expect(surface()!.style.top).toBe('24px')
    // The stretch grows out of the button's centre.
    expect(surface()!.style.transformOrigin).toBe('50px 20px')
  })

  it('bottom-end meets at the top-end corner, and RTL mirrors bottom-start', async () => {
    const { trigger } = mountMenu({ placement: 'bottom-end' }, { ...BUTTON, left: 266 })
    await openMenu(trigger)
    expect(surface()!.style.left).toBe(`${266 + 100 - MENU.w}px`)
    expect(surface()!.style.top).toBe('24px')
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
    const host = document.createElement('div')
    host.style.direction = 'rtl'
    document.body.append(host)
    const open = ref(false)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WMenu, { items, glass: true, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, {
            activator: ({ props: p }: ActivatorProps) => h('button', { ...p, id: 'rtl-trigger' }, 'Actions'),
          }),
      }),
      { attachTo: host, global: real },
    )
    mounted.push(w)
    const t = document.getElementById('rtl-trigger')!
    t.getBoundingClientRect = () => rect({ left: 266, top: 24, width: 100, height: 40 })
    await openMenu(t)
    expect(surface()!.style.left).toBe(`${266 + 100 - MENU.w}px`)
  })

  it('the first painted frame is the button itself: its rect and corner radius, not the panel', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    // inset(top right bottom left round r): the button's 100 × 40 box at the panel's top-start corner.
    expect(clip()).toEqual([0, MENU.w - 100, MENU.h - 40, 0, 20])
    expect(rim().style.inset).toBe(`0px ${MENU.w - 100}px ${MENU.h - 40}px 0px`)
    expect(rim().style.borderRadius).toBe('20px')
    expect(list().style.opacity).toBe('0')
  })

  it('a pressed (scaled-down) button still starts the morph from its resting box', async () => {
    const { trigger } = mountMenu()
    // WButton's press feedback: scale(0.96) about the centre — the drawn rect shrinks, the layout box does not.
    trigger.getBoundingClientRect = () => rect({ left: 26, top: 24.8, width: 96, height: 38.4 })
    patch(trigger, 'offsetWidth', { get: () => 100 })
    patch(trigger, 'offsetHeight', { get: () => 40 })
    await openMenu(trigger)
    // The surface is placed over, and the clip starts at, the full 100 × 40 box — not the 96 × 38.4 drawn one.
    expect(surface()!.style.left).toBe('24px')
    expect(clip()).toEqual([0, MENU.w - 100, MENU.h - 40, 0, 20])
  })

  it('marks the hidden button as the morph source (CSS drops its press shape) and unmarks it after', async () => {
    const { trigger, open } = mountMenu()
    await openMenu(trigger)
    expect(trigger.hasAttribute('data-wk-morph-source')).toBe(true)
    open.value = false
    await frames(2000)
    expect(trigger.hasAttribute('data-wk-morph-source')).toBe(false)
  })

  it('grows frame by frame into the full panel, the rows fading in late; then the inline styles go', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    const seen: number[][] = []
    const rows: number[] = []
    for (let i = 0; i < 12; i++) {
      await frames(16)
      if (!glass().style.clipPath) break
      seen.push(clip())
      rows.push(parseFloat(list().style.opacity))
    }
    expect(seen.length).toBeGreaterThan(4)
    // Width and height open up (insets shrink) and the corner rounds out towards 24 px.
    expect(seen.at(-1)![1]!).toBeLessThan(seen[0]![1]!)
    expect(seen.at(-1)![2]!).toBeLessThan(seen[0]![2]!)
    expect(seen.at(-1)![4]!).toBeGreaterThan(20)
    // Liquid, not a uniform scale: width leads height.
    const mid = seen[2]!
    expect(mid[1]! / (MENU.w - 100)).toBeLessThan(mid[2]! / (MENU.h - 40))
    // The rows wait for the glass.
    expect(rows[0]).toBe(0)
    expect(Math.max(...rows)).toBeGreaterThan(0)
    await frames(1500)
    expect(glass().style.clipPath).toBe('')
    expect(rim().style.inset).toBe('')
    expect(surface()!.style.scale).toBe('')
    expect(surface()!.style.opacity).toBe('')
    expect(list().style.opacity).toBe('')
  })

  it('adhering glass: the lens takes the shape and the refraction layer is shifted back, never clipped (nor the glass)', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    // What WGlass renders when it refracts with edge adhesion (jsdom has no SVG backdrop filters).
    const lens = document.createElement('span')
    lens.className = 'wk-glass__lens'
    const layer = document.createElement('span')
    layer.className = 'wk-glass__backdrop'
    layer.dataset.pad = '30'
    layer.style.setProperty('--_reach', '30px')
    lens.append(layer)
    glass().prepend(lens)
    const content = glass().querySelector<HTMLElement>(':scope > .wk-glass__content')!
    await frames(48)
    // A clip on the glass would make it the layer's backdrop root (the layer would refract nothing).
    expect(glass().style.clipPath).toBe('')
    const sides = lens.style.inset.split(' ').map((v) => parseFloat(v))
    expect(sides).toHaveLength(4)
    expect(sides[2]).toBeGreaterThan(0) // still opening: the bottom is pulled in
    expect(parseFloat(lens.style.borderRadius)).toBeGreaterThan(0)
    // The layer stays put (its filter keeps its geometry): its CSS insets it by the lens's insets, set
    // as variables on the lens, plus its own reach, negated. Nothing inline a re-render of WGlass could undo.
    const vars = ['t', 'r', 'b', 'l'].map((k) => parseFloat(lens.style.getPropertyValue(`--_clip-${k}`)))
    vars.forEach((v, i) => expect(v).toBeCloseTo(sides[i]!, 3))
    expect(layer.style.inset).toBe('')
    expect(layer.style.clipPath).toBe('') // Chromium clips a backdrop filter's output to a clip's bounding box only
    expect(content.style.clipPath).toMatch(/^inset\(.* round .*px\)$/)
    await frames(1500)
    expect(lens.style.inset).toBe('')
    expect(lens.style.borderRadius).toBe('')
    for (const k of ['t', 'r', 'b', 'l']) expect(lens.style.getPropertyValue(`--_clip-${k}`)).toBe('')
    expect(layer.style.getPropertyValue('--_reach')).toBe('30px')
    expect(content.style.clipPath).toBe('')
  })

  it('hides the button while the menu is up and brings it back as the glass folds into it', async () => {
    const { trigger, open } = mountMenu()
    trigger.style.opacity = '0.9' // an author style survives
    await openMenu(trigger)
    expect(trigger.style.opacity).toBe('0')
    await frames(1500)
    expect(trigger.style.opacity).toBe('0')
    open.value = false
    await nextTick()
    await nextTick()
    // Folding: still in the document, no longer taking input, the button still hidden at first.
    expect(surface()).not.toBeNull()
    expect(surface()!.style.pointerEvents).toBe('none')
    await frames(16)
    expect(trigger.style.opacity).toBe('0')
    const insets: number[] = []
    for (let i = 0; i < 40 && surface(); i++) {
      insets.push(clip()[1] ?? NaN)
      await frames(16)
    }
    // It shrinks back towards the button's width, then is removed, and the button is back.
    expect(insets.filter((v) => !Number.isNaN(v)).at(-1)!).toBeGreaterThan(MENU.w - 100 - 8)
    expect(surface()).toBeNull()
    expect(trigger.style.opacity).toBe('0.9')
  })

  it('closing while still opening folds back from where it got to', async () => {
    const { trigger, open } = mountMenu()
    await openMenu(trigger)
    await frames(64)
    const reached = clip()[1]!
    expect(reached).toBeLessThan(MENU.w - 100)
    open.value = false
    await nextTick()
    await nextTick()
    await frames(16)
    // Not restarted from the full panel (inset ≈ 0): continuing from where it got to.
    expect(clip()[1]!).toBeGreaterThan(reached * 0.5)
    await frames(1500)
    expect(surface()).toBeNull()
    expect(trigger.style.opacity).toBe('')
  })

  it('an external anchor (a context-menu target) is not hidden', async () => {
    const target = document.createElement('div')
    document.body.append(target)
    target.getBoundingClientRect = () => rect(BUTTON)
    const open = ref(false)
    const w = mount(
      defineComponent({
        setup: () => () => h(WMenu, { items, glass: true, anchor: target, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }),
      }),
      { attachTo: document.body, global: real },
    )
    mounted.push(w)
    await nextTick()
    open.value = true
    await nextTick()
    await nextTick()
    expect(glass().style.clipPath).not.toBe('') // it still morphs out of the target…
    await frames(32)
    expect(surface()!.style.top).toBe('24px')
    expect(target.style.opacity).toBe('')
  })

  it('reduced motion: nothing grows or stretches, the panel only fades', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    const { trigger } = mountMenu()
    await openMenu(trigger)
    await frames(48)
    expect(glass().style.clipPath).toBe('')
    expect(surface()!.style.scale).toBe('')
    // Faded layer by layer (--_fade, see menu.css), never by the surface's opacity (see the pacing tests).
    expect(surface()!.style.opacity).toBe('')
    const o = parseFloat(surface()!.style.getPropertyValue('--_fade'))
    expect(o).toBeGreaterThan(0)
    expect(o).toBeLessThan(1)
    expect(trigger.style.opacity).toBe('0')
    await frames(400)
    expect(surface()!.style.getPropertyValue('--_fade')).toBe('')
  })

  it('an initially open menu morphs in as well, and its button is hidden', async () => {
    const open = ref(true)
    mountMenuOpen(open)
    await nextTick()
    await nextTick()
    const trigger = document.getElementById('trigger')!
    expect(trigger.style.opacity).toBe('0')
    expect(glass().style.clipPath).not.toBe('')
    await frames(1500)
    expect(glass().style.clipPath).toBe('')
  })

  it('unmounting mid-morph gives the button back', async () => {
    const { trigger, w } = mountMenu()
    await openMenu(trigger)
    await frames(32)
    expect(trigger.style.opacity).toBe('0')
    w.unmount()
    mounted.splice(mounted.indexOf(w), 1)
    expect(trigger.style.opacity).toBe('')
  })

  it('submenus keep the cascade: beside their item, CSS transition, no clip', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    await frames(1500)
    const more = [...document.querySelectorAll<HTMLElement>('.wk-menu__item')][2]!
    more.getBoundingClientRect = () => rect({ left: 32, top: 120, width: 164, height: 40 })
    more.click()
    await nextTick()
    await nextTick()
    const sub = document.querySelector<HTMLElement>('.wk-menu--submenu')!
    expect(sub.classList.contains('wk-popover-enter-from') || sub.classList.contains('wk-popover-enter-active')).toBe(true)
    expect(sub.querySelector<HTMLElement>('.wk-menu__glass')!.style.clipPath).toBe('')
    expect(sub.classList.contains('wk-popover--right')).toBe(true)
  })

  it('a plain (non-glass) menu keeps its DOM and opens beside the button', async () => {
    const { trigger } = mountMenu({ glass: false })
    await openMenu(trigger)
    const s = document.querySelector<HTMLElement>('.wk-menu')!
    expect(s.querySelector('.wk-menu__rim')).toBeNull()
    expect(s.style.top).toBe(`${24 + 40 + 4}px`)
    expect(trigger.style.opacity).toBe('')
  })
})

describe('createGlassMorph helpers', () => {
  it('reads the corner radius, including percentages and capsules, capped to half the short side', () => {
    const el = document.createElement('div')
    document.body.append(el)
    el.style.borderRadius = '999px'
    expect(cornerRadius(el, 100, 40)).toBe(20)
    el.style.borderRadius = '50%'
    expect(cornerRadius(el, 100, 40)).toBe(20)
    el.style.borderRadius = '8px'
    expect(cornerRadius(el, 100, 40)).toBe(8)
    el.style.borderRadius = ''
    expect(cornerRadius(el, 100, 40)).toBe(0)
  })

  it('dispose restores a hidden source even with nothing running', () => {
    const a = document.createElement('button')
    a.style.opacity = '0.5'
    const m = createGlassMorph({ anchor: () => a, hideSource: () => true, reduced: () => false, radius: 24 })
    const el = document.createElement('div')
    document.body.append(el)
    m.enter(el, () => {})
    expect(a.style.opacity).toBe('0')
    m.dispose()
    expect(a.style.opacity).toBe('0.5')
  })
})

describe('the drop frame (glassMotion="drop", after Glisse’s measured iOS menu)', () => {
  /** The 100 × 40 button at the panel's top-start corner, a 20 px capsule; the panel 180 × 270, 24 px corners. */
  const geo = (o: Partial<DropGeometry> = {}): DropGeometry => ({
    width: 180,
    height: 270,
    anchor: { left: 0, top: 0, right: 100, bottom: 40 },
    anchorRadius: 20,
    radius: 24,
    leaving: false,
    ...o,
  })
  const box = (f: ReturnType<typeof dropFrame>) => [f.left, f.top, f.width, f.height].map((v) => Math.round(v * 1000) / 1000)

  it('starts as the button (its box and corners, the glass not yet shown) and lands as the panel', () => {
    const a = dropFrame(0, geo())
    expect(box(a)).toEqual([0, 0, 100, 40])
    expect([a.corner, a.head, a.foot, a.lean]).toEqual([20, 20, 20, 0])
    expect([a.surfaceOpacity, a.anchorOpacity, a.glyph.opacity, a.content.opacity]).toEqual([0, 1, 1, 0])
    const z = dropFrame(1, geo())
    expect(box(z)).toEqual([0, 0, 180, 270])
    expect([z.corner, z.head, z.foot, z.lean, z.landed]).toEqual([24, 24, 24, 0, 1])
    expect([z.surfaceOpacity, z.anchorOpacity, z.glyph.opacity]).toEqual([1, 0, 0])
    expect(z.content).toEqual({ opacity: 1, blur: 0, scale: 1, left: 0, top: 0 })
    // The spring's overshoot never shows (closing runs it through its start).
    expect(dropFrame(1.05, geo())).toEqual(z)
    expect(dropFrame(-0.2, geo())).toEqual(a)
  })

  it('draws in, falls below the button leaning back towards it, as an egg narrow at its head', () => {
    expect(dropFrame(0.15, geo()).width).toBeLessThan(92) // drawn in as it lets go
    const f = dropFrame(0.25, geo())
    expect(f.top).toBeGreaterThan(0) // fallen
    expect(f.height).toBeGreaterThan(f.width) // taller than wide while it falls
    expect(Math.abs(f.lean)).toBeCloseTo(dropTilt(0.25), 6)
    expect(dropTilt(0.25)).toBeCloseTo(sampleCurve(DROP_TILT, 0.25) * 0.7, 9) // the measured tilt, softened
    expect(f.lean).toBeLessThan(0) // held by its left edge: it turns anticlockwise, back towards the button
    expect(f.head).toBeGreaterThan(f.foot)
    expect(f.landed).toBe(0) // a capsule, not yet the card's corners
    expect(f.corner).toBeCloseTo(Math.min(f.width, f.height) / 2, 6)
    // A short fall that comes back up smoothly, long before the end: the top is home by 75 %, so
    // nothing creeps up (or is taken back under the menu) while the card is all but open.
    const falls = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t) => dropFrame(t, geo()).top)
    expect(Math.max(...falls)).toBeGreaterThan(10)
    expect(Math.max(...falls)).toBeLessThanOrEqual(20)
    for (const t of [0.75, 0.8, 0.9, 0.95]) expect(dropFrame(t, geo()).top).toBeCloseTo(0, 9)
  })

  it('a wide button grows tall gradually: no jump on the first frames', () => {
    let last = dropFrame(0, geo()).height
    for (let t = 0.01; t <= 0.2; t += 0.01) {
      const h = dropFrame(t, geo()).height
      expect(h - last).toBeLessThan(12)
      last = h
    }
  })

  it('mirrors for a panel held by the button’s right edge (bottom-end, or start in RTL)', () => {
    const right = geo({ anchor: { left: 80, top: 0, right: 180, bottom: 40 } })
    for (const t of [0.1, 0.25, 0.5, 0.8]) {
      const l = dropFrame(t, geo())
      const r = dropFrame(t, right)
      expect(r.heldRight).toBe(true)
      expect(r.left).toBeCloseTo(180 - l.left - l.width, 6)
      expect([r.top, r.width, r.height]).toEqual([l.top, l.width, l.height])
      expect(r.lean).toBeCloseTo(-l.lean, 9)
      expect(r.content.left).toBeCloseTo(180 - l.content.left - 180 * l.content.scale, 6)
    }
  })

  it('rises from the button’s foot where the panel opens upwards: the motion turned over', () => {
    const up = geo({ anchor: { left: 0, top: 230, right: 100, bottom: 270 } })
    for (const t of [0.1, 0.25, 0.5, 0.8]) {
      const d = dropFrame(t, geo())
      const u = dropFrame(t, up)
      expect(u.up).toBe(true)
      expect(u.top).toBeCloseTo(270 - d.top - d.height, 6)
      expect(u.lean).toBeCloseTo(-d.lean, 9)
      expect(u.foot).toBeCloseTo(d.head, 6) // narrow towards the button, below
      expect(u.content.top + 270 * u.content.scale).toBeCloseTo(u.top + u.height, 6) // laid out from its foot
    }
  })

  it('the rows: larger than the glass until it is most of the card’s width, coming into focus; closing they go first', () => {
    const early = dropFrame(0.2, geo())
    expect(early.content.opacity).toBe(0)
    const mid = dropFrame(0.5, geo())
    expect(mid.content.scale).toBeCloseTo(Math.min(1, (1.2 * mid.width) / 180), 9)
    expect(mid.content.blur).toBeGreaterThan(0)
    expect(mid.content.left + (180 * mid.content.scale) / 2).toBeCloseTo(mid.left + mid.width / 2, 6) // about its middle
    expect(mid.content.top).toBeCloseTo(mid.top, 9) // from its top
    expect(dropFrame(0.5, geo({ leaving: true })).content.opacity).toBeLessThan(mid.content.opacity)
    // The button's icon is lost in the glass early.
    expect(dropFrame(0.25, geo()).glyph.opacity).toBe(0)
  })
})

describe('WMenu glass — the drop in the menu', () => {
  const lit = () => {
    // What WGlass renders once its rim light is painted (jsdom has no canvas to paint it).
    const span = document.createElement('span')
    span.className = 'wk-glass__rim'
    glass().insertBefore(span, glass().querySelector(':scope > .wk-glass__content'))
    return span
  }

  it('falls out of the button: its icon travels with it, it leans, the button fades frame by frame; then the inline styles go', async () => {
    const { trigger } = mountMenu({ glassMotion: 'drop' })
    await openMenu(trigger)
    const rimLight = lit()
    const glyph = surface()!.querySelector<HTMLElement>('.wk-menu__glyph')!
    expect(glyph.textContent).toBe('Actions')
    expect(glyph.getAttribute('aria-hidden')).toBe('true')
    expect(trigger.style.transition).toBe('none')
    const leans: number[] = []
    for (let i = 0; i < 8; i++) {
      await frames(16)
      leans.push(parseFloat(surface()!.style.rotate) || 0)
    }
    expect(Math.min(...leans)).toBeLessThan(-3) // held at its start: anticlockwise
    expect(surface()!.style.opacity).toBe('') // never an opacity on the refraction layer's ancestors
    expect(trigger.style.opacity).toBe('0')
    expect(glass().style.clipPath).toMatch(/^inset\(.* round .*px \/ .*px .*px .*px .*px\)$/) // an egg's radii
    expect(rim().style.borderRadius).toContain('/')
    expect(rimLight.style.filter).toBe('opacity(0)') // the card's lit rim waits for it to land
    expect(rimLight.style.clipPath).toMatch(/^inset\(/)
    expect(list().style.transform).toMatch(/^translate\(.*\) scale\(.*\)$/)
    await frames(1500)
    expect(surface()!.querySelector('.wk-menu__glyph')).toBeNull()
    for (const v of [glass().style.clipPath, rim().style.inset, rim().style.borderRadius, surface()!.style.rotate, surface()!.style.translate, surface()!.style.opacity, surface()!.style.getPropertyValue('--_fade'), list().style.transform, list().style.filter, list().style.opacity, rimLight.style.filter, rimLight.style.clipPath]) expect(v).toBe('')
  })

  it('closing runs it back, slower, carrying the icon back into the button, and is over as it reaches it', async () => {
    const { trigger, open, w } = mountMenu({ glassMotion: 'drop' })
    trigger.style.opacity = '0.9' // an author style survives
    await openMenu(trigger)
    await frames(1500)
    open.value = false
    await nextTick()
    await nextTick()
    expect(surface()!.querySelector('.wk-menu__glyph')).not.toBeNull()
    const glyphs: number[] = []
    let n = 0
    while (surface() && n < 60) {
      await frames(16)
      n++
      const g = surface()?.querySelector<HTMLElement>('.wk-menu__glyph')
      if (g) glyphs.push(parseFloat(g.style.opacity))
    }
    expect(surface()).toBeNull()
    expect(n).toBeGreaterThan(10) // slower than it opened…
    expect(n).toBeLessThan(30) // …and over at once, not settling about the button
    expect(Math.max(...glyphs)).toBeGreaterThan(0.5)
    expect(trigger.style.opacity).toBe('0.9')
    expect(w.findComponent(WMenu).emitted('closed')).toHaveLength(1)
  })

  it('the grow morph also keeps the card’s lit rim off until it lands', async () => {
    const { trigger } = mountMenu()
    await openMenu(trigger)
    const rimLight = lit()
    await frames(32)
    expect(rimLight.style.filter).toBe('opacity(0)')
    await frames(1500)
    expect(rimLight.style.filter).toBe('')
    expect(rimLight.style.clipPath).toBe('')
  })

  it('reduced motion: the drop is a cross-fade as well (nothing falls, no icon)', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    const { trigger } = mountMenu({ glassMotion: 'drop' })
    await openMenu(trigger)
    await frames(32)
    expect(surface()!.querySelector('.wk-menu__glyph')).toBeNull()
    expect(surface()!.style.rotate).toBe('')
    expect(glass().style.clipPath).toBe('')
    expect(trigger.style.opacity).toBe('0')
  })

  it('an icon button lends the drop its icon, not its text', async () => {
    const open = ref(false)
    const Host = defineComponent({
      setup: () => () =>
        h(WMenu, { items, label: 'More', glass: true, glassMotion: 'drop', open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, {
          activator: ({ props: p }: ActivatorProps) =>
            h('button', { ...p, id: 'trigger', 'aria-label': 'More', ref: (el: unknown) => el && ((el as HTMLElement).getBoundingClientRect = () => rect(BUTTON)) }, [
              h('svg', { id: 'dots', viewBox: '0 0 24 24' }, [h('circle', { cx: 12, cy: 12, r: 2 })]),
              h('span', 'More'),
            ]),
        }),
    })
    mounted.push(mount(Host, { attachTo: document.body, global: real }))
    document.getElementById('trigger')!.click()
    await nextTick()
    await nextTick()
    const glyph = surface()!.querySelector('.wk-menu__glyph')!
    expect(glyph.querySelector('svg circle')).not.toBeNull()
    expect(glyph.querySelector('#dots')).toBeNull() // ids are not duplicated
    expect(glyph.textContent).toBe('')
  })

  it('unmounting mid-drop removes the icon and gives the button back', async () => {
    const { trigger, w } = mountMenu({ glassMotion: 'drop' })
    trigger.style.opacity = '0.7'
    await openMenu(trigger)
    await frames(32)
    w.unmount()
    mounted.splice(mounted.indexOf(w), 1)
    expect(document.querySelector('.wk-menu__glyph')).toBeNull()
    expect(trigger.style.opacity).toBe('0.7')
  })
})

describe('WMenu glass — frame pacing and cost', () => {
  /** A glass menu surface over the button, and a hand-driven frame clock (each frame's timestamp chosen). */
  function rig(motion: 'drop' | 'grow') {
    const el = document.createElement('div')
    el.className = 'wk-popover wk-menu wk-menu--glass'
    el.style.left = `${BUTTON.left}px`
    el.style.top = `${BUTTON.top}px`
    el.innerHTML =
      '<div class="wk-menu__glass"><span class="wk-glass__lens"><span class="wk-glass__backdrop"></span></span><div class="wk-glass__content"><div class="wk-menu__list"></div></div></div><span class="wk-menu__rim"></span>'
    document.body.append(el)
    const anchor = document.createElement('button')
    anchor.style.borderRadius = '20px'
    anchor.getBoundingClientRect = () => rect(BUTTON)
    document.body.append(anchor)
    const queue: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const m = createGlassMorph({ anchor: () => anchor, hideSource: () => true, reduced: () => false, radius: 24, motion: () => motion })
    const tick = (ts: number) => queue.shift()?.(ts)
    return { el, m, tick, pending: () => queue.length }
  }
  afterEach(() => vi.unstubAllGlobals())
  /** The drop after steps of `dts` seconds: its spring, and its lean following the measured tilt. */
  function expected(dts: number[]) {
    const t = new SpringSimulation(DROP_OPEN, 0)
    const lean = new SpringSimulation(DROP_LEAN, 0)
    t.setTarget(1)
    for (const dt of dts) {
      t.step(dt)
      lean.setTarget(dropTilt(t.position))
      lean.step(dt)
    }
    return dropFrame(t.position, { width: MENU.w, height: MENU.h, anchor: { left: 0, top: 0, right: 100, bottom: 40 }, anchorRadius: 20, radius: 24, leaving: false }, lean.position)
  }

  it('the first frame takes one frame’s step however late it comes (a cold mount never skips the drop’s start)', () => {
    const { el, m, tick } = rig('drop')
    m.enter(el, () => {})
    expect(el.style.getPropertyValue('--_fade')).toBe('0') // the mount frame: still the button
    tick(5000) // the first frame, long after the mount (maps built, styles resolved)
    const f = expected([1 / 60])
    expect(parseFloat(el.style.getPropertyValue('--_fade'))).toBeCloseTo(f.surfaceOpacity, 3)
    expect(parseFloat(el.style.rotate) || 0).toBeCloseTo(f.lean, 2)
  })

  it('a stalled frame steps at most 40 ms: the motion slows for a moment, it does not jump', () => {
    const { el, m, tick } = rig('drop')
    m.enter(el, () => {})
    tick(1000)
    const fade = () => parseFloat(el.style.getPropertyValue('--_fade') || '1')
    tick(1200) // 200 ms later
    const f = expected([1 / 60, 0.04])
    expect(fade()).toBeCloseTo(f.surfaceOpacity, 3)
    expect(parseFloat(el.style.rotate) || 0).toBeCloseTo(f.lean, 2)
  })

  it.each(['drop', 'grow'] as const)('%s: layout is read once as the run starts, never per frame', (motion) => {
    const { el, m, tick, pending } = rig(motion)
    const cs = vi.spyOn(window, 'getComputedStyle')
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    m.enter(el, () => {})
    const atStart = [cs.mock.calls.length, box.mock.calls.length]
    expect(atStart[0]).toBeGreaterThan(0)
    for (let i = 1; i <= 12 && pending(); i++) tick(16.7 * i)
    expect([cs.mock.calls.length, box.mock.calls.length]).toEqual(atStart)
    cs.mockRestore()
    box.mockRestore()
  })

  it('re-reads the layout only when the surface is moved (WPopover repositions it on scroll)', () => {
    const { el, m, tick } = rig('grow')
    m.enter(el, () => {})
    tick(16)
    const cs = vi.spyOn(window, 'getComputedStyle')
    tick(33)
    expect(cs).not.toHaveBeenCalled()
    el.style.top = `${BUTTON.top - 10}px`
    tick(50)
    expect(cs).toHaveBeenCalled()
    cs.mockRestore()
  })

  it('fades the glass by --_fade on each painted layer: never by an opacity on the surface or the lens', () => {
    const { el, m, tick } = rig('grow')
    m.enter(el, () => {})
    tick(16)
    const lens = el.querySelector<HTMLElement>('.wk-glass__lens')!
    const v = parseFloat(el.style.getPropertyValue('--_fade'))
    expect(v).toBeGreaterThan(0)
    expect(v).toBeLessThan(1)
    expect([el.style.opacity, lens.style.opacity]).toEqual(['', ''])
    // The menu's CSS gives the layers (the refraction layer itself, never its ancestors) that opacity.
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/menu.css'), 'utf8')
    const rule = css.match(/([^{}]*)\{\s*opacity:\s*var\(--_fade, 1\);\s*\}/)
    expect(rule).not.toBeNull()
    const selectors = rule![1]!.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((x) => x.trim())
    expect(selectors).toEqual(expect.arrayContaining(['.wk-menu__glass > .wk-glass__lens > .wk-glass__backdrop', '.wk-menu__glass > .wk-glass__content', '.wk-menu__rim']))
    expect(selectors.some((x) => /wk-glass__lens$|wk-popover|wk-menu--glass$/.test(x))).toBe(false)
  })

  it('the refraction layer is placed by its CSS from the lens’s insets and its reach (one write per frame)', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass.css'), 'utf8')
    const rule = css.match(/\.wk-glass__backdrop \{([^}]*)\}/)![1]!.replace(/\s+/g, ' ')
    for (const k of ['t', 'r', 'b', 'l']) expect(rule).toContain(`calc(-1 * (var(--_reach, 0px) + var(--_clip-${k}, 0px)))`)
  })

  it('the lean builds and settles on its own spring: never more than 2.5° in a frame, a soft 4.5–8° at its peak', () => {
    const { el, m, tick, pending } = rig('drop')
    m.enter(el, () => {})
    const leans = [0]
    for (let i = 1; i <= 40 && pending(); i++) {
      tick(1000 + (1000 / 60) * i)
      leans.push(parseFloat(el.style.rotate) || 0)
    }
    const steps = leans.slice(1).map((v, i) => Math.abs(v - leans[i]!))
    expect(Math.max(...steps)).toBeLessThanOrEqual(2.5)
    const peak = Math.max(...leans.map(Math.abs))
    expect(peak).toBeGreaterThan(4.5) // still a lean worth the name…
    expect(peak).toBeLessThanOrEqual(8) // …but a soft one
    expect(leans.at(-1)).toBe(0) // at rest: no rotation left
  })

  /** Each frame's visible box (from the rim, which takes the shape's geometry) until the run ends. */
  function boxes(motion: 'drop' | 'grow') {
    const { el, m, tick, pending } = rig(motion)
    const rim = el.querySelector<HTMLElement>('.wk-menu__rim')!
    let done = 0
    m.enter(el, () => done++)
    const out: { top: number; right: number; bottom: number; left: number; scale: string }[] = []
    let i = 1
    for (; i <= 90 && pending(); i++) {
      tick(1000 + (1000 / 60) * i)
      const [t, r, b, l] = (rim.style.inset || '0px 0px 0px 0px').split(' ').map((v) => parseFloat(v))
      out.push({ top: t!, right: MENU.w - r!, bottom: MENU.h - b!, left: l!, scale: el.style.scale })
    }
    return { out, frames: i - 1, done, rim, el }
  }

  it.each(['drop', 'grow'] as const)('%s: arrives without passing the card, and nothing jumps as it lands', (motion) => {
    const { out, frames, done, rim, el } = boxes(motion)
    expect(done).toBe(1)
    // Soft: it takes its time (≈ 0.4–0.6 s at 60 Hz)…
    expect(frames).toBeGreaterThanOrEqual(24)
    expect(frames).toBeLessThanOrEqual(40)
    // …never reaches past the card (no extra height under the menu to be taken back) or stretches it…
    for (const f of out) {
      expect(f.bottom).toBeLessThanOrEqual(MENU.h + 1e-6)
      expect(f.right).toBeLessThanOrEqual(MENU.w + 1e-6)
      expect(f.scale).toBe('')
    }
    // …its foot only ever moves down (no bounce back up) and slows into place…
    const feet = out.map((f) => f.bottom)
    for (let k = 1; k < feet.length; k++) expect(feet[k]!).toBeGreaterThanOrEqual(feet[k - 1]! - 1e-6)
    const steps = feet.slice(1).map((v, k) => v - feet[k]!)
    expect(steps.at(-1)!).toBeLessThan(2)
    // …and the run ends the moment it lands: its last painted frame is the card, so clearing the
    // motion's styles changes nothing on screen (no last step, no extra height vanishing).
    const last = out.at(-1)!
    expect([last.top, last.right, last.bottom, last.left].map((v) => Math.round(v * 100) / 100)).toEqual([0, MENU.w, MENU.h, 0])
    expect(rim.style.inset).toBe('')
    expect(el.style.getPropertyValue('--_fade')).toBe('')
  })

  it('the drop’s shape is all there by LANDED_AT (the spring’s slow last 2 % changes nothing)', () => {
    const g: DropGeometry = { width: 180, height: 270, anchor: { left: 0, top: 0, right: 40, bottom: 40 }, anchorRadius: 20, radius: 24, leaving: false }
    const at = dropFrame(LANDED_AT, g, 0)
    expect(at).toEqual(dropFrame(1, g, 0))
    expect(dropFrame(LANDED_AT - 0.01, g, 0).height).toBeLessThan(270)
  })

  it('samples its curves smoothly: through every sample, never past its neighbours', () => {
    for (let i = 0; i < DROP_TILT.length; i++) expect(sampleCurve(DROP_TILT, i / (DROP_TILT.length - 1))).toBeCloseTo(DROP_TILT[i]!, 9)
    for (let x = 0; x <= 1; x += 0.0025) {
      const v = sampleCurve(DROP_TILT, x)
      const i = Math.min(DROP_TILT.length - 2, Math.floor(x * (DROP_TILT.length - 1)))
      expect(v).toBeGreaterThanOrEqual(Math.min(DROP_TILT[i]!, DROP_TILT[i + 1]!) - 1e-9)
      expect(v).toBeLessThanOrEqual(Math.max(DROP_TILT[i]!, DROP_TILT[i + 1]!) + 1e-9)
    }
    // No kinks: the slope changes gradually across a sample (here, as the lean starts to build).
    const d = (x: number) => (sampleCurve(DROP_TILT, x + 1e-4) - sampleCurve(DROP_TILT, x - 1e-4)) / 2e-4
    expect(Math.abs(d(0.1 - 1e-3) - d(0.1 + 1e-3))).toBeLessThan(5)
  })
})
