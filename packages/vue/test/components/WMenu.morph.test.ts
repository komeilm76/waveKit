/**
 * The iOS 26 glass menu presentation: the menu opens over its button, morphs out of the button's
 * own shape, hides the button while it is up, and folds back into it on dismissal.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import { createGlassMorph, cornerRadius } from '../../src/components/WMenu/morph.ts'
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
    layer.style.inset = '-30px'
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
    // The layer stays put (its filter keeps its geometry): its insets are the lens's, plus its own reach, negated.
    expect(layer.style.inset.split(' ').map((v) => parseFloat(v))).toEqual(sides.map((v) => -30 - v))
    expect(layer.style.clipPath).toBe('') // Chromium clips a backdrop filter's output to a clip's bounding box only
    expect(content.style.clipPath).toMatch(/^inset\(.* round .*px\)$/)
    await frames(1500)
    expect(lens.style.inset).toBe('')
    expect(lens.style.borderRadius).toBe('')
    expect(layer.style.inset).toBe('-30px')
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
    const o = parseFloat(surface()!.style.opacity)
    expect(o).toBeGreaterThan(0)
    expect(o).toBeLessThan(1)
    expect(trigger.style.opacity).toBe('0')
    await frames(400)
    expect(surface()!.style.opacity).toBe('')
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
