import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WGlassTabs from '../../src/components/WGlassTabs/WGlassTabs.vue'
import WGlass from '../../src/components/WGlass/WGlass.vue'
import type { TabItem } from '../../src/components/WTabs/types.ts'
import { pointer, setMedia } from '../helpers.ts'

/*
 * jsdom has no layout: tabs are given the iOS tab bar geometry (76 × 54 items, 4 px inset, so a
 * 4-tab bar is 312 px wide) through offset* getters, mirrored in RTL like a real flex row. A
 * vertical bar stacks 120 × 40 rows (4 px inset), the same in both directions.
 */
const W = 76
const PAD = 4
const VW = 120
const VH = 40
const isVertical = (el: HTMLElement) => !!el.closest('.wk-glass-tabs--vertical')
const tabCount = (list: HTMLElement) => list.querySelectorAll(':scope > .wk-glass-tabs__tab').length
const tabIndex = (el: HTMLElement) => [...el.parentElement!.querySelectorAll(':scope > .wk-glass-tabs__tab')].indexOf(el)
const isRtl = (el: HTMLElement) => el.closest('[dir]')?.getAttribute('dir') === 'rtl'
const descriptors = ['offsetLeft', 'offsetWidth', 'offsetHeight', 'offsetTop', 'clientWidth', 'clientHeight'] as const
const saved: Partial<Record<(typeof descriptors)[number], PropertyDescriptor | undefined>> = {}
beforeAll(() => {
  for (const k of descriptors) saved[k] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k) ?? Object.getOwnPropertyDescriptor(Element.prototype, k)
  const def = (k: (typeof descriptors)[number], get: (el: HTMLElement) => number) =>
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get() { return get(this as HTMLElement) } })
  const isTab = (el: HTMLElement) => el.classList.contains('wk-glass-tabs__tab')
  const isList = (el: HTMLElement) => el.classList.contains('wk-glass-tabs__list')
  def('offsetLeft', (el) => {
    if (!isTab(el)) return 0
    if (isVertical(el)) return PAD
    const n = tabCount(el.parentElement!)
    const i = tabIndex(el)
    return PAD + W * (isRtl(el) ? n - 1 - i : i)
  })
  def('offsetTop', (el) => (isTab(el) ? (isVertical(el) ? PAD + VH * tabIndex(el) : PAD) : 0))
  def('offsetWidth', (el) => (isTab(el) ? (isVertical(el) ? VW : W) : isList(el) ? listW(el) : 0))
  def('offsetHeight', (el) => (isTab(el) ? (isVertical(el) ? VH : 54) : isList(el) ? listH(el) : 0))
  def('clientWidth', (el) => (isList(el) ? listW(el) : 0))
  def('clientHeight', (el) => (isList(el) ? listH(el) : 0))
})
afterAll(() => {
  for (const k of descriptors) {
    const d = saved[k]
    if (d) Object.defineProperty(HTMLElement.prototype, k, d)
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k]
  }
})
function listW(list: HTMLElement) {
  return isVertical(list) ? VW + PAD * 2 : PAD * 2 + W * tabCount(list)
}
function listH(list: HTMLElement) {
  return isVertical(list) ? PAD * 2 + VH * tabCount(list) : 62
}

const items: TabItem[] = [
  { value: 'home', label: 'Home' },
  { value: 'explore', label: 'Explore' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'profile', label: 'Profile' },
]
/** Centre x of tab i (LTR), in list coordinates = client coordinates (the list sits at x 0). */
const cx = (i: number) => PAD + W * i + W / 2

const mounted: VueWrapper[] = []
function mountTabs(props: Record<string, unknown> = {}, opts: { rtl?: boolean; slots?: Record<string, unknown> } = {}) {
  const model = ref<string | number>((props.modelValue as string) ?? 'home')
  const changes: Array<string | number> = []
  const Host = defineComponent({
    setup: () => () =>
      h('div', { dir: opts.rtl ? 'rtl' : 'ltr', style: opts.rtl ? 'direction: rtl' : undefined }, [
        h(
          WGlassTabs,
          {
            items,
            label: 'Sections',
            ...props,
            modelValue: model.value,
            'onUpdate:modelValue': (v: string | number) => (model.value = v),
            onChange: (v: string | number) => changes.push(v),
          },
          opts.slots,
        ),
      ]),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  const list = w.find('.wk-glass-tabs__list').element as HTMLElement
  list.getBoundingClientRect = () => ({ left: 0, top: 0, width: listW(list), height: listH(list), right: listW(list), bottom: listH(list), x: 0, y: 0, toJSON: () => ({}) })
  const tabs = () => w.findAll<HTMLButtonElement>('[role="tab"]').map((t) => t.element)
  const root = () => w.find('.wk-glass-tabs').element as HTMLElement
  const lensX = () => parseFloat(root().style.getPropertyValue('--_lx'))
  const lensY = () => parseFloat(root().style.getPropertyValue('--_lt'))
  return { w, model, changes, list, tabs, root, lensX, lensY }
}
const flush = async () => {
  await nextTick()
  await nextTick()
}

describe('WGlassTabs', () => {
  beforeEach(() => setMedia('(prefers-reduced-motion: reduce)', false))
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
  })

  describe('semantics', () => {
    it('is a labelled WAI-ARIA tablist with one tab stop on the selected tab', async () => {
      const { w, tabs } = mountTabs({ modelValue: 'explore' })
      await flush()
      const list = w.find('[role="tablist"]')
      expect(list.attributes('aria-label')).toBe('Sections')
      expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false'])
      expect(tabs().map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1])
      expect(tabs().every((t) => t.type === 'button')).toBe(true)
    })

    it('the tinted copy and the lens are hidden from assistive technology', async () => {
      const { w } = mountTabs()
      await flush()
      expect(w.find('.wk-glass-tabs__copy').attributes('aria-hidden')).toBe('true')
      expect(w.find('.wk-glass-tabs__lens').attributes('aria-hidden')).toBe('true')
      expect(w.find('.wk-glass-tabs__pill').attributes('aria-hidden')).toBe('true')
      // the copy repeats every label, but only the real tabs are in the accessibility tree
      expect(w.findAll('.wk-glass-tabs__copy .wk-glass-tabs__label')).toHaveLength(4)
      expect(w.findAll('.wk-glass-tabs__copy [role]')).toHaveLength(0)
    })

    it('unbound: the first enabled tab is selected', async () => {
      const w = mount(WGlassTabs, { props: { items: [{ value: 'a', label: 'A', disabled: true }, { value: 'b', label: 'B' }] }, attachTo: document.body })
      mounted.push(w)
      await flush()
      expect(w.findAll('[role="tab"]')[1]!.attributes('aria-selected')).toBe('true')
    })

    it('panels: the tabpanel is labelled by the selected tab and shows its content', async () => {
      const { w, tabs } = mountTabs({}, { slots: { default: ({ value }: { value: string }) => h('p', { class: 'body' }, `panel ${value}`) } })
      await flush()
      const panel = w.find('[role="tabpanel"]')
      expect(panel.attributes('aria-labelledby')).toBe(tabs()[0]!.id)
      expect(tabs()[0]!.getAttribute('aria-controls')).toBe(panel.attributes('id'))
      expect(w.find('.body').text()).toBe('panel home')
    })

    it('marks itself ready after mount (before that, plain CSS tints the selected tab)', async () => {
      const { root } = mountTabs()
      await flush()
      expect(root().hasAttribute('data-ready')).toBe(true)
    })
  })

  describe('tap and keyboard', () => {
    it('click selects and emits change; a disabled tab does nothing', async () => {
      const { tabs, model, changes } = mountTabs({ items: [...items.slice(0, 3), { ...items[3]!, disabled: true }] })
      await flush()
      tabs()[2]!.click()
      await flush()
      expect(model.value).toBe('inbox')
      expect(changes).toEqual(['inbox'])
      tabs()[3]!.click()
      await flush()
      expect(model.value).toBe('inbox')
      expect(tabs()[3]!.getAttribute('aria-disabled')).toBe('true')
    })

    it('arrows select (automatic activation), skip disabled tabs and wrap; Home / End', async () => {
      const { tabs, model } = mountTabs({ items: [items[0]!, { ...items[1]!, disabled: true }, items[2]!, items[3]!] })
      await flush()
      const key = async (k: string) => {
        ;(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
        await flush()
      }
      tabs()[0]!.focus()
      await key('ArrowRight')
      expect(model.value).toBe('inbox')
      expect(document.activeElement).toBe(tabs()[2])
      await key('End')
      expect(model.value).toBe('profile')
      await key('ArrowRight')
      expect(model.value).toBe('home')
      await key('ArrowLeft')
      expect(model.value).toBe('profile')
      await key('Home')
      expect(model.value).toBe('home')
    })

    it('RTL: ArrowLeft moves to the next tab', async () => {
      const { tabs, model } = mountTabs({}, { rtl: true })
      await flush()
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      await flush()
      expect(model.value).toBe('explore')
    })

    it('manual activation: arrows move focus only, Enter or Space selects', async () => {
      const { tabs, model } = mountTabs({ activation: 'manual' })
      await flush()
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await flush()
      expect(document.activeElement).toBe(tabs()[1])
      expect(model.value).toBe('home')
      expect(tabs()[1]!.tabIndex).toBe(0)
      tabs()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
      await flush()
      expect(model.value).toBe('explore')
    })
  })

  describe('lens', () => {
    it('rests on the selected tab and moves to a newly selected one', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true) // springs jump: positions are exact
      const { tabs, lensX, root } = mountTabs({ modelValue: 'explore' })
      await flush()
      expect(lensX()).toBe(PAD + W)
      expect(root().style.getPropertyValue('--_lw')).toBe(`${W}px`)
      tabs()[3]!.click()
      await flush()
      expect(lensX()).toBe(PAD + W * 3)
    })

    it('follows v-model changes from outside', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { model, lensX } = mountTabs()
      await flush()
      model.value = 'inbox'
      await flush()
      expect(lensX()).toBe(PAD + W * 2)
    })

    it('RTL: the lens sits on the first tab at the right end', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { lensX } = mountTabs({}, { rtl: true })
      await flush()
      expect(lensX()).toBe(PAD + W * 3)
    })

    it('without reduced motion it springs there over several frames', async () => {
      const { tabs, lensX } = mountTabs()
      await flush()
      tabs()[3]!.click()
      await flush()
      await new Promise((r) => setTimeout(r, 50))
      const mid = lensX()
      expect(mid).toBeGreaterThan(PAD)
      expect(mid).toBeLessThan(PAD + W * 3)
      await new Promise((r) => setTimeout(r, 1200))
      expect(lensX()).toBeCloseTo(PAD + W * 3, 0)
    })

    /** A parent that writes `:items="[…]"` inline: a new (equal) array on every render. */
    function mountInline() {
      const model = ref<string | number>('home')
      const extra = ref<TabItem[]>([])
      const rename = ref('')
      const Host = defineComponent({
        setup: () => () =>
          h(WGlassTabs, {
            items: [...items.map((i) => ({ ...i, label: i.value === 'inbox' && rename.value ? rename.value : i.label })), ...extra.value],
            label: 'Sections',
            modelValue: model.value,
            'onUpdate:modelValue': (v: string | number) => (model.value = v),
          }),
      })
      const w = mount(Host, { attachTo: document.body })
      mounted.push(w)
      const list = w.find('.wk-glass-tabs__list').element as HTMLElement
      list.getBoundingClientRect = () => ({ left: 0, top: 0, width: listW(list), height: listH(list), right: listW(list), bottom: listH(list), x: 0, y: 0, toJSON: () => ({}) })
      const lensX = () => parseFloat((w.find('.wk-glass-tabs').element as HTMLElement).style.getPropertyValue('--_lx'))
      const tabs = () => w.findAll<HTMLButtonElement>('[role="tab"]').map((t) => t.element)
      return { w, model, extra, rename, lensX, tabs }
    }

    it('items written inline (a new equal array each render) do not cut the slide short: the lens still springs', async () => {
      const { tabs, lensX, model } = mountInline()
      await flush()
      tabs()[3]!.click() // the selection re-renders the parent, which passes a new items array
      await flush()
      expect(model.value).toBe('profile')
      await new Promise((r) => setTimeout(r, 50))
      const mid = lensX()
      expect(mid).toBeGreaterThan(PAD) // it left…
      expect(mid).toBeLessThan(PAD + W * 3) // …and has not jumped to the end
      await new Promise((r) => setTimeout(r, 1200))
      expect(lensX()).toBeCloseTo(PAD + W * 3, 0)
    })

    it('only a real change of the items remeasures the tabs (renamed, added), not a new equal array', async () => {
      const { w, extra, rename } = mountInline()
      await flush()
      const reads = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get')
      await w.vm.$forceUpdate()
      await flush()
      expect(reads).not.toHaveBeenCalled()
      rename.value = 'Messages'
      await flush()
      expect(reads).toHaveBeenCalled()
      reads.mockClear()
      extra.value = [{ value: 'more', label: 'More' }]
      await flush()
      expect(reads.mock.calls.length).toBeGreaterThanOrEqual(5) // all five tabs measured
      reads.mockRestore()
    })

    it('a mouse click travels like a tap: the lens lifts into glass on the way, then drops', async () => {
      const { tabs, root } = mountTabs()
      await flush()
      const lift = () => parseFloat(root().style.getPropertyValue('--_lift'))
      tabs()[2]!.dispatchEvent(pointer('pointerdown', { clientX: cx(2), clientY: 30 }))
      tabs()[2]!.dispatchEvent(pointer('pointerup', { clientX: cx(2), clientY: 30 }))
      tabs()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      await flush()
      await new Promise((r) => setTimeout(r, 120))
      expect(lift()).toBeGreaterThan(0.3)
      await new Promise((r) => setTimeout(r, 900))
      expect(lift()).toBeLessThan(0.02)
    })

    it('a keyboard selection travels like a click: the lens lifts on the way and drops on arrival', async () => {
      const { tabs, root } = mountTabs()
      await flush()
      const lift = () => parseFloat(root().style.getPropertyValue('--_lift') || '0')
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      await flush()
      await new Promise((r) => setTimeout(r, 120))
      expect(lift()).toBeGreaterThan(0.3)
      await new Promise((r) => setTimeout(r, 900))
      expect(lift()).toBeLessThan(0.02)
      // Enter on a selected tab (manual activation) changes nothing: no travel.
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await flush()
      await new Promise((r) => setTimeout(r, 80))
      expect(lift()).toBeLessThan(0.02)
    })

    it('a manual-activation Enter selects and travels; focus-only arrows do not lift; reduced motion stays down', async () => {
      const { tabs, root } = mountTabs({ activation: 'manual' })
      await flush()
      const lift = () => parseFloat(root().style.getPropertyValue('--_lift') || '0')
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      await flush()
      await new Promise((r) => setTimeout(r, 80))
      expect(lift()).toBe(0) // arrows only moved focus; the lens did not travel
      tabs()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await flush()
      await new Promise((r) => setTimeout(r, 120))
      expect(lift()).toBeGreaterThan(0.3) // the selection travels like a click's
      await new Promise((r) => setTimeout(r, 900))
      expect(lift()).toBeLessThan(0.02)
      setMedia('(prefers-reduced-motion: reduce)', true)
      await flush()
      tabs()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
      tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await flush()
      await new Promise((r) => setTimeout(r, 80))
      expect(lift()).toBeLessThan(0.02) // reduced motion: the selection changes without the lift
    })

    it('lifted, a convex lens magnifies the tab under it and a concave one shrinks it', async () => {
      for (const curvature of ['convex', 'concave', 'lip'] as const) {
        const { tabs, root } = mountTabs({ curvature })
        await flush()
        const mag = () => parseFloat(root().style.getPropertyValue('--_mag'))
        expect(mag()).toBe(1) // at rest neither
        tabs()[2]!.dispatchEvent(pointer('pointerdown', { clientX: cx(2), clientY: 30 }))
        tabs()[2]!.dispatchEvent(pointer('pointerup', { clientX: cx(2), clientY: 30 }))
        tabs()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
        await flush()
        await new Promise((r) => setTimeout(r, 120))
        if (curvature === 'convex') expect(mag()).toBeGreaterThan(1.04)
        else expect(mag()).toBeLessThan(0.99) // the lip's copy shrinks with its centre; its rim still refracts inward (a material lens, asserted in glass-unification)
        expect(mag()).toBeGreaterThanOrEqual(0.94) // the copy shrinks by 6 % at most (the dish's own lens adds the rest)
        expect(mag()).toBeLessThan(1.17)
      }
    })

    it('lifted, a convex lens rises out of the bar (grows past the tab); a concave dish settles into it', async () => {
      for (const curvature of ['convex', 'concave'] as const) {
        const { tabs, root } = mountTabs({ curvature })
        await flush()
        const v = (k: string) => root().style.getPropertyValue(k)
        tabs()[2]!.dispatchEvent(pointer('pointerdown', { clientX: cx(2), clientY: 30 }))
        tabs()[2]!.dispatchEvent(pointer('pointerup', { clientX: cx(2), clientY: 30 }))
        tabs()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
        await flush()
        await new Promise((r) => setTimeout(r, 120))
        expect(parseFloat(v('--_lift'))).toBeGreaterThan(0.3)
        // Every curvature now defaults to outset: the dish too (its deeper, regular-thickness rim
        // and outward reach read like the saddles'; an inset dish drew a timid grey pill beside
        // them). Grown, the minifying lens still only ever scales down.
        expect(v('--_grow')).toBe('10px') // laid out at the lifted size (outset: the bar's padding + 6)
        expect(parseFloat(v('--_sy'))).toBeGreaterThan(1) // drawn larger than the tab: it overhangs the bar
        // Across its travel the glass is laid out at its largest and only scaled down (upscaled, its
        // rim blurs); along it, it stretches with the speed while moving.
        expect(parseFloat(v('--_gy'))).toBeLessThanOrEqual(1)
      }
    })

    it('bubble sizes the lifted lens for every curvature: inset inside the tab, onset to the bar edge, outset past it', async () => {
      for (const [bubble, growBy] of [['inset', -2], ['onset', PAD], ['outset', PAD + 6]] as const) {
        for (const curvature of ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] as const) {
          const { list, root, tabs } = mountTabs({ bubble, curvature })
          await flush()
          const at = `${curvature} ${bubble}`
          const v = (k: string) => parseFloat(root().style.getPropertyValue(k))
          expect(root().classList.contains(`wk-glass-tabs--bubble-${bubble}`), at).toBe(true)
          // Held on the lens until it has settled, lifted and still (no speed stretch).
          tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30 }))
          for (let k = 1; k <= 6; k++) list.dispatchEvent(pointer('pointermove', { clientX: cx(0) + 5 * k, clientY: 30 }))
          await flush()
          await new Promise((r) => setTimeout(r, 700))
          expect(v('--_lift'), at).toBeCloseTo(1, 2)
          // drawn growBy px larger on each side (smaller for inset): across the bar, the bar's padding
          // is PAD, so onset ends on its edge and outset 6px past it
          expect(v('--_lh') * v('--_sy'), at).toBeCloseTo(v('--_lh') + 2 * growBy, 1)
          expect(v('--_lw') * v('--_sx'), at).toBeCloseTo(v('--_lw') + 2 * growBy, 1)
          // laid out at its largest and only ever scaled down
          expect(root().style.getPropertyValue('--_grow'), at).toBe(`${Math.max(0, growBy)}px`)
          expect(v('--_gy'), at).toBeLessThanOrEqual(1)
          expect(v('--_gx'), at).toBeLessThanOrEqual(1)
          // the resting pill hands over to the lens at the lens's size
          expect(v('--_px'), at).toBeCloseTo(v('--_sx'), 6)
          expect(v('--_py'), at).toBeCloseTo(v('--_sy'), 6)
          // A convex lens magnifies only when it is at least the tab's size (a magnified tab would
          // outgrow an inset lens and lose its label's edges); a concave one always shrinks. A
          // saddle is the mix: convex along the bar, concave across it (`saddle-inverse` the other
          // way round), each axis zooming as its side of the glass does.
          const minifies = curvature === 'concave' || curvature === 'lip' || curvature === 'saddle-inverse'
          if (minifies) expect(v('--_mag'), at).toBeCloseTo(0.94, 2)
          else if (bubble === 'inset') expect(v('--_mag'), at).toBe(1)
          else expect(v('--_mag'), at).toBeCloseTo(1.16, 2)
          if (curvature === 'saddle') expect(v('--_mag-across'), at).toBeCloseTo(0.94, 2)
          else if (curvature === 'saddle-inverse') expect(v('--_mag-across'), at).toBeCloseTo(bubble === 'inset' ? 1 : 1.16, 2)
          else expect(v('--_mag-across'), at).toBe(v('--_mag')) // the lip, like the dome and the dish, zooms both axes alike
          list.dispatchEvent(pointer('pointerup', { clientX: cx(0) + 30, clientY: 30 }))
          await flush()
        }
      }
    }, 20_000) // fifteen real-time lifts

    it('saddle: a clear convex material turned concave across the bar (x along a horizontal bar, y along a vertical one); its tinted copy widens and flattens', async () => {
      for (const orientation of ['horizontal', 'vertical'] as const) {
        const { w, root } = mountTabs({ curvature: 'saddle', orientation })
        await flush()
        expect(root().classList.contains('wk-glass-tabs--saddle'), orientation).toBe(true)
        expect(root().classList.contains('wk-glass-tabs--concave'), orientation).toBe(false)
        const lens = w.findAllComponents(WGlass).find((g) => g.classes('wk-glass-tabs__lens'))!
        expect(lens.props('saddle'), orientation).toBe(orientation === 'vertical' ? 'y' : 'x')
        // The saddle's corners reach outward through each diagonal (the user's spec).
        expect(lens.props('saddleCorner'), orientation).toBe('outward')
        expect(lens.props('material'), orientation).toMatchObject({ preset: 'clear', curvature: 'convex', frost: 'none' })
        expect([lens.props('tint'), lens.props('radius')], orientation).toEqual(['none', 999])
        expect(w.findAllComponents(WGlass).filter((g) => g.classes('wk-glass-tabs__lens')), orientation).toHaveLength(1)
      }
      // The convex and concave lenses are not saddles.
      for (const curvature of ['convex', 'concave'] as const) {
        const { w } = mountTabs({ curvature })
        await flush()
        expect(w.findAllComponents(WGlass).find((g) => g.classes('wk-glass-tabs__lens'))!.props('saddle'), curvature).toBeUndefined()
      }
      // The copy zooms along the bar by --_mag and across it by --_mag-across (axes swapped when vertical).
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css).toMatch(/\n  \.wk-glass-tabs__copy-track \{[^}]*transform: scale\(var\(--_mag\), var\(--_mag-across\)\);/)
      expect(css).toContain('.wk-glass-tabs--vertical .wk-glass-tabs__copy-track { transform: scale(var(--_mag-across), var(--_mag)); }')
    })

    it('every curvature defaults to outset (their looks before the prop)', async () => {
      for (const [curvature, bubble] of [['convex', 'outset'], ['concave', 'outset'], ['saddle', 'outset'], ['saddle-inverse', 'outset']] as const) {
        const { root } = mountTabs({ curvature })
        await flush()
        expect(root().classList.contains(`wk-glass-tabs--bubble-${bubble}`), curvature).toBe(true)
        expect(root().className.match(/wk-glass-tabs--bubble-/g), curvature).toHaveLength(1)
      }
    })

    it('dragging fast never draws the glass above its layout: the speed stretch shares the growth budget', async () => {
      for (const [bubble, growBy] of [['inset', -2], ['onset', PAD], ['outset', PAD + 6]] as const) {
        const { list, root, tabs } = mountTabs({ bubble })
        await flush()
        const at = bubble
        const v = (k: string) => parseFloat(root().style.getPropertyValue(k))
        tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30 }))
        // A brisk drag: wide jumps so the chase spring builds speed.
        for (let k = 1; k <= 8; k++) {
          list.dispatchEvent(pointer('pointermove', { clientX: cx(0) + 14 * k, clientY: 30 }))
          await new Promise((r) => setTimeout(r, 16))
        }
        expect(v('--_lift'), at).toBeGreaterThan(0.3)
        // The drawn lens (--_lw × --_sx) never exceeds the laid-out glass (--_lw + 2 × --_grow):
        // upscaling a backdrop-filtered element blurs its rim into a halo and smears its map.
        expect(v('--_lw') * v('--_sx'), at).toBeLessThanOrEqual(v('--_lw') + 2 * Math.max(0, growBy) + 1e-6)
        expect(v('--_gx'), at).toBeLessThanOrEqual(1 + 1e-9)
        expect(v('--_gy'), at).toBeLessThanOrEqual(1 + 1e-9)
        list.dispatchEvent(pointer('pointerup', { clientX: cx(0) + 120, clientY: 30 }))
        await flush()
      }
    })

    it('saddle-inverse: the other saddle, concave along the bar (its lens bends the other way; the convex axis turns with a vertical bar); its tinted copy narrows and stretches', async () => {
      for (const orientation of ['horizontal', 'vertical'] as const) {
        const { w, root } = mountTabs({ curvature: 'saddle-inverse', orientation })
        await flush()
        expect(root().classList.contains('wk-glass-tabs--saddle-inverse'), orientation).toBe(true)
        expect(root().classList.contains('wk-glass-tabs--saddle'), orientation).toBe(false)
        expect(root().classList.contains('wk-glass-tabs--concave'), orientation).toBe(false)
        const lens = w.findAllComponents(WGlass).find((g) => g.classes('wk-glass-tabs__lens'))!
        // WGlass `saddle` names the convex axis: across the bar here (y), along it once vertical (x).
        expect(lens.props('saddle'), orientation).toBe(orientation === 'vertical' ? 'x' : 'y')
        // The inverse crosses its bends directly through the corners (approved as-is).
        expect(lens.props('saddleCorner'), orientation).toBe('direct')
        expect(lens.props('material'), orientation).toMatchObject({ preset: 'clear', curvature: 'convex', frost: 'none' })
        expect([lens.props('tint'), lens.props('radius')], orientation).toEqual(['none', 999])
        expect(w.findAllComponents(WGlass).filter((g) => g.classes('wk-glass-tabs__lens')), orientation).toHaveLength(1)
      }
      // A plain saddle keeps its own axis: along a horizontal bar (x), across a vertical one (y).
      for (const [curvature, orientation, axis] of [['saddle', 'horizontal', 'x'], ['saddle', 'vertical', 'y']] as const) {
        const { w } = mountTabs({ curvature, orientation })
        await flush()
        expect(w.findAllComponents(WGlass).find((g) => g.classes('wk-glass-tabs__lens'))!.props('saddle'), curvature + ' ' + orientation).toBe(axis)
      }
    })

    it('no lift for a keyboard "click" (detail 0), the selected tab, or under reduced motion', async () => {
      const { tabs, root } = mountTabs()
      await flush()
      const lift = () => parseFloat(root().style.getPropertyValue('--_lift') || '0')
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30 }))
      tabs()[0]!.dispatchEvent(pointer('pointerup', { clientX: cx(0), clientY: 30 }))
      tabs()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      tabs()[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
      await flush()
      await new Promise((r) => setTimeout(r, 80))
      expect(lift()).toBe(0)
      setMedia('(prefers-reduced-motion: reduce)', true)
      await flush()
      tabs()[3]!.dispatchEvent(pointer('pointerdown', { clientX: cx(3), clientY: 30 }))
      tabs()[3]!.dispatchEvent(pointer('pointerup', { clientX: cx(3), clientY: 30 }))
      tabs()[3]!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      await flush()
      await new Promise((r) => setTimeout(r, 80))
      expect(lift()).toBe(0)
    })
  })

  describe('sizing (glass-tabs.css)', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = (sel: string) => {
      // A top-level rule of the layer (two-space indent), not one nested in a media query or a longer
      // selector that merely ends the same way.
      const i = css.indexOf(`\n  ${sel} {`)
      expect(i, sel).toBeGreaterThan(-1)
      return css.slice(i + 1, css.indexOf('}', i))
    }
    it('tabs and their tinted copies share equal grid columns that may shrink below their content', () => {
      const r = rule('.wk-glass-tabs__list, .wk-glass-tabs__copy-track')
      expect(r).toMatch(/display:\s*grid/)
      expect(r).toMatch(/grid-auto-columns:\s*minmax\(0,\s*1fr\)/)
      expect(r).toMatch(/grid-auto-flow:\s*column/)
    })
    it('no hard minimum tab width: the bar never overflows a narrow phone', () => {
      const tab = rule('.wk-glass-tabs__tab, .wk-glass-tabs__copy-tab')
      expect(tab).toMatch(/min-inline-size:\s*0/)
      expect(css).not.toMatch(/__tab[^{]*\{[^}]*min-inline-size:\s*(6[4-9]|7\d)px/)
    })
    it('the 76 px iOS item width and the 14 px label padding are preferences that give way', () => {
      expect(rule('.wk-glass-tabs--stacked .wk-glass-tabs__face::before')).toMatch(/inline-size:\s*68px;\s*max-inline-size:\s*100%/)
      const strut = rule(`.wk-glass-tabs:not(.wk-glass-tabs--stacked) .wk-glass-tabs__face::before,
  .wk-glass-tabs:not(.wk-glass-tabs--stacked) .wk-glass-tabs__face::after`)
      expect(strut).toMatch(/flex:\s*0 10000 auto/)
      expect(strut).toMatch(/min-inline-size:\s*0/)
    })
    it('without SVG refraction the lens stays clear (no frosted blur over the magnified tab)', () => {
      expect(rule('.wk-glass-tabs__lens.wk-glass:not(.wk-glass--refraction)')).not.toMatch(/blur/)
    })
    it('the resting pill scales by --_px/--_py (the lens\'s scale, except under reduced motion), after the shared rule it overrides', () => {
      expect(rule('.wk-glass-tabs__pill')).toMatch(/transform:\s*translate\(var\(--_lx\), var\(--_lt\)\) scale\(var\(--_px\), var\(--_py\)\)/)
      expect(css.indexOf('\n  .wk-glass-tabs__pill {')).toBeGreaterThan(css.indexOf('\n  .wk-glass-tabs__pill, .wk-glass-tabs__shadow, .wk-glass-tabs__lens {'))
      expect(rule('.wk-glass-tabs')).toMatch(/--_px: 1;\s*--_py: 1;/)
    })

    it('opaque glass (reduced transparency): no lens over the lifted label; the pill stands in for it at its size', () => {
      // The opaque lens hid the tinted copy, which sits in the bar's glass, a stacking context below it.
      const m = css.match(/@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n  \}/)
      expect(m).not.toBeNull()
      expect(m![1]).toMatch(/\.wk-glass-tabs \.wk-glass-tabs__lens\.wk-glass \{ display: none; \}/)
      expect(m![1]).toMatch(/\.wk-glass-tabs \.wk-glass-tabs__pill \{ opacity: 1; transform: translate\(var\(--_lx\), var\(--_lt\)\) scale\(var\(--_sx\), var\(--_sy\)\); \}/)
      // the plain pill carries no shading of its own, so a lifted concave dish keeps its sunk shading
      expect(m![1]).not.toMatch(/__shadow/)
    })

    it('the lifted bubble casts its shadow from a sibling: the lens is masked (feathered), which would clip its own', () => {
      expect(rule('.wk-glass-tabs__lens.wk-glass')).toMatch(/box-shadow:\s*none/)
      expect(rule('.wk-glass-tabs__shadow')).toMatch(/box-shadow:\s*0 6px 16px -6px rgb\(0 0 0 \/ calc\(var\(--_lift\) \* 0\.4\)\)/)
      // drawn where the lens is drawn: the resting-geometry rule shared with the pill
      expect(rule('.wk-glass-tabs__pill, .wk-glass-tabs__shadow, .wk-glass-tabs__lens')).toMatch(/transform:\s*translate\(var\(--_lx\), var\(--_lt\)\) scale\(var\(--_sx\), var\(--_sy\)\)/)
      expect(css).toMatch(/:not\(\[data-ready\]\) \.wk-glass-tabs__shadow/)
    })
  })

  describe('lens calibration (soft-edged dome, liquid-glass.md §10)', () => {
    it('a wide convex-circle rim, squeezing to half, feathered, with dispersion; the shadow sits right under it', async () => {
      const { w } = mountTabs()
      await flush()
      const lens = w.findAllComponents({ name: 'WGlass' }).find((g) => g.classes().includes('wk-glass-tabs__lens'))!
      expect(lens.props()).toMatchObject({ surface: 'convex-circle', bezel: 24, thickness: 18, minScale: 0.5, specular: 0.75, feather: 0.6, dispersion: 0.3, blur: 0, tint: 'none' })
      const shadow = w.find('.wk-glass-tabs__shadow')
      expect(shadow.attributes('aria-hidden')).toBe('true')
      expect(shadow.element.nextElementSibling).toBe(lens.element)
    })
  })

  describe('drag the active tab onto another tab', () => {
    const drag = async (list: HTMLElement, from: number, to: number, type = 'mouse', steps = 6) => {
      list.querySelectorAll<HTMLElement>(':scope > .wk-glass-tabs__tab')
      const startTab = [...list.querySelectorAll<HTMLElement>(':scope > .wk-glass-tabs__tab')].find((t) => t.offsetLeft <= from && from < t.offsetLeft + W)!
      startTab.dispatchEvent(pointer('pointerdown', { clientX: from, clientY: 30, pointerType: type }))
      for (let k = 1; k <= steps; k++) list.dispatchEvent(pointer('pointermove', { clientX: from + ((to - from) * k) / steps, clientY: 30, pointerType: type }))
      await flush()
      return startTab
    }
    const release = async (list: HTMLElement, x: number, type = 'mouse') => {
      list.dispatchEvent(pointer('pointerup', { clientX: x, clientY: 30, pointerType: type }))
      await flush()
    }

    it('mouse: dragging the active tab onto another tab selects that tab on release', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model, changes, root, lensX, tabs } = mountTabs()
      await flush()
      tabs()[0]!.focus() // a browser focuses a button on mouse down
      await drag(list, cx(0), cx(2))
      expect(root().classList.contains('wk-glass-tabs--dragging')).toBe(true)
      expect(model.value).toBe('home') // nothing commits while dragging
      expect(lensX()).toBeCloseTo(PAD + W * 2, 0) // the lens follows the pointer (reduced motion too)
      await release(list, cx(2))
      expect(model.value).toBe('inbox')
      expect(changes).toEqual(['inbox'])
      expect(root().classList.contains('wk-glass-tabs--dragging')).toBe(false)
      expect(document.activeElement).toBe(list.querySelectorAll('[role="tab"]')[2])
    })

    it('touch: a drag does not pull focus in (no keyboard ring), but the tab stop moves to the new tab', async () => {
      const { list, model, tabs } = mountTabs()
      await flush()
      ;(document.activeElement as HTMLElement | null)?.blur()
      await drag(list, cx(0), cx(2), 'touch')
      await release(list, cx(2), 'touch')
      expect(model.value).toBe('inbox')
      expect(document.activeElement).toBe(document.body)
      expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0, -1])
    })

    it('the lens is the bar\'s sibling, not inside it (a glass bar is a backdrop root the lens could not see past)', async () => {
      const { w } = mountTabs()
      await flush()
      const lens = w.find('.wk-glass-tabs__lens').element
      expect(lens.closest('.wk-glass-tabs__bar')).toBeNull()
      expect(lens.parentElement!.classList.contains('wk-glass-tabs__frame')).toBe(true)
      expect(lens.parentElement!.querySelector(':scope > .wk-glass-tabs__bar')).not.toBeNull()
    })

    it('the click that ends a drag does not select the tab the drag started on', async () => {
      const { list, model, tabs } = mountTabs()
      await flush()
      await drag(list, cx(0), cx(3))
      await release(list, cx(3))
      expect(model.value).toBe('profile')
      // browsers fire click on the common ancestor / pressed tab after pointerup
      tabs()[0]!.click()
      await flush()
      expect(model.value).toBe('profile')
      // the next real click works
      tabs()[1]!.click()
      await flush()
      expect(model.value).toBe('explore')
    })

    it('release picks the tab nearest to the lens, even released off the bar', async () => {
      const { list, model } = mountTabs()
      await flush()
      await drag(list, cx(0), cx(1) + 30) // just short of the middle between tabs 1 and 2
      await release(list, cx(1) + 30)
      expect(model.value).toBe('explore')
    })

    it('idle tabs dim on hover (pointer devices) and further on press, but not once the press is a drag', () => {
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css).toMatch(/@media \(hover: hover\)\s*\{\s*\.wk-glass-tabs__tab:not\(\[aria-disabled='true'\], \[aria-selected='true'\]\):hover \.wk-glass-tabs__face \{ opacity: 0\.72; \}/)
      expect(css).toMatch(/\.wk-glass-tabs:not\(\.wk-glass-tabs--dragging\) \.wk-glass-tabs__tab:not\(\[aria-disabled='true'\], \[aria-selected='true'\]\):active \.wk-glass-tabs__face \{ opacity: 0\.56; \}/)
      expect(css).not.toMatch(/\}\s*\.wk-glass-tabs__tab:not\([^)]*\):active/)
    })

    it('the glass lens is laid out at its lifted size and drawn 1:1 when lifted (no upscaled backdrop filter)', async () => {
      const { root, tabs } = mountTabs()
      await flush()
      const v = (k: string) => root().style.getPropertyValue(k)
      expect(v('--_grow')).toBe('10px')
      expect(parseFloat(v('--_gx'))).toBeCloseTo(W / (W + 20), 4) // at rest: scaled down to the tab
      expect(parseFloat(v('--_gy'))).toBeCloseTo(54 / (54 + 20), 4)
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30, pointerType: 'touch' }))
      await new Promise((r) => setTimeout(r, 700))
      expect(parseFloat(v('--_lift'))).toBeCloseTo(1, 2)
      expect(parseFloat(v('--_gx'))).toBeCloseTo(1, 2)
      expect(parseFloat(v('--_gy'))).toBeCloseTo(1, 2)
      // The pill and the clip: the tab grown by 10 px a side (outset).
      expect(parseFloat(v('--_sx'))).toBeCloseTo((W + 20) / W, 2)
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const lens = css.match(/\}\s*\.wk-glass-tabs__lens\s*\{([^}]*)\}/)![1]!
      expect(lens).toMatch(/width:\s*calc\(var\(--_lw\) \+ 2 \* var\(--_grow\)\)/)
      expect(lens).toMatch(/height:\s*calc\(var\(--_lh\) \+ 2 \* var\(--_grow\)\)/)
      expect(lens).toMatch(/transform:\s*translate\(calc\(var\(--_lx\) - var\(--_grow\)\), calc\(var\(--_lt\) - var\(--_grow\)\)\) scale\(var\(--_gx\), var\(--_gy\)\)/)
    })

    it('under reduced motion nothing grows: the lens shows at its lifted size at once, the pill keeps the tab size', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      // Growth per side, lifted: inset settles 2px inside the tab, onset reaches the bar's edge (its
      // padding), outset rises 4px past it.
      for (const [bubble, growBy] of [['inset', -2], ['onset', PAD], ['outset', PAD + 6]] as const) {
        for (const curvature of ['convex', 'concave'] as const) {
          const { list, root } = mountTabs({ bubble, curvature })
          await flush()
          const v = (k: string) => parseFloat(root().style.getPropertyValue(k))
          const at = `${curvature} ${bubble}`
          expect(v('--_sx'), at).toBe(1) // at rest: the tab's size
          expect(v('--_sy'), at).toBe(1)
          await drag(list, cx(0), cx(0) + 30)
          await new Promise((r) => setTimeout(r, 60)) // the lift (a fade here) runs in frames
          expect(v('--_lift'), at).toBeGreaterThan(0)
          // the lens: its lifted size, not grown into (no stretch either)
          expect(v('--_sx'), at).toBeCloseTo(1 + (2 * growBy) / v('--_lw'), 6)
          expect(v('--_sy'), at).toBeCloseTo(1 + (2 * growBy) / v('--_lh'), 6)
          expect(root().style.getPropertyValue('--_grow'), at).toBe(`${Math.max(0, growBy)}px`)
          // the resting pill and the tabs under the glass: as they are
          expect(v('--_px'), at).toBe(1)
          expect(v('--_py'), at).toBe(1)
          expect(v('--_mag'), at).toBe(1)
          await release(list, cx(0) + 30)
        }
      }
    })

    it('touch: the press lifts the lens at once (no hold), and the drag selects', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model, root, tabs } = mountTabs()
      await flush()
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30, pointerType: 'touch' }))
      await flush()
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(true)
      for (const x of [cx(0) + 20, cx(1), cx(2), cx(3)]) list.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 32, pointerType: 'touch' }))
      list.dispatchEvent(pointer('pointerup', { clientX: cx(3), clientY: 32, pointerType: 'touch' }))
      await flush()
      expect(model.value).toBe('profile')
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(false)
    })

    it('past the last tab the lens rubber-bands instead of following 1:1, then the last tab wins', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model, lensX } = mountTabs()
      await flush()
      const max = PAD + W * 3
      await drag(list, cx(0), cx(3) + 100)
      const x = lensX()
      expect(x).toBeGreaterThan(max)
      expect(x).toBeLessThan(max + 100 / 2) // well short of the raw 100 px overshoot
      await release(list, cx(3) + 100)
      expect(model.value).toBe('profile')
      expect(lensX()).toBe(max)
    })

    it('RTL: dragging toward the left selects the following tabs', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model } = mountTabs({}, { rtl: true })
      await flush()
      // tab 0 is at the right end (x 232..308); drag it onto tab 2 (x 80..156)
      await drag(list, PAD + W * 3 + W / 2, PAD + W + W / 2)
      await release(list, PAD + W + W / 2)
      expect(model.value).toBe('inbox')
    })

    it('a drag onto a disabled tab settles on the nearest enabled tab', async () => {
      const { list, model } = mountTabs({ items: [items[0]!, items[1]!, { ...items[2]!, disabled: true }, items[3]!] })
      await flush()
      await drag(list, cx(0), cx(2) - 10)
      await release(list, cx(2) - 10)
      expect(model.value).toBe('explore')
    })

    it('a vertical swipe is left to the page: nothing is selected and the lens returns', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model, tabs, lensX, root } = mountTabs()
      await flush()
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30, pointerType: 'touch' }))
      for (const y of [40, 60, 90]) list.dispatchEvent(pointer('pointermove', { clientX: cx(0) + 2, clientY: y, pointerType: 'touch' }))
      await flush()
      // the lens lets go as soon as the gesture reads as vertical, not at the end of the scroll
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(false)
      list.dispatchEvent(pointer('pointerup', { clientX: cx(0) + 2, clientY: 90, pointerType: 'touch' }))
      await flush()
      expect(model.value).toBe('home')
      expect(lensX()).toBe(PAD)
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(false)
    })

    it('pointercancel mid-drag snaps back without selecting', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, model, lensX, root } = mountTabs()
      await flush()
      await drag(list, cx(0), cx(2), 'touch')
      list.dispatchEvent(pointer('pointercancel', { clientX: cx(2), clientY: 30, pointerType: 'touch' }))
      await flush()
      expect(model.value).toBe('home')
      expect(lensX()).toBe(PAD)
      expect(root().classList.contains('wk-glass-tabs--dragging')).toBe(false)
    })

    it('a small wobble under the slop is still a tap (the click selects)', async () => {
      const { list, model, tabs } = mountTabs()
      await flush()
      tabs()[1]!.dispatchEvent(pointer('pointerdown', { clientX: cx(1), clientY: 30 }))
      list.dispatchEvent(pointer('pointermove', { clientX: cx(1) + 2, clientY: 30 }))
      list.dispatchEvent(pointer('pointerup', { clientX: cx(1) + 2, clientY: 30 }))
      tabs()[1]!.click()
      await flush()
      expect(model.value).toBe('explore')
    })

    it('draggable=false: taps only', async () => {
      const { list, model, root, tabs } = mountTabs({ draggable: false })
      await flush()
      await drag(list, cx(0), cx(2), 'touch')
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(false)
      await release(list, cx(2), 'touch')
      expect(model.value).toBe('home')
      tabs()[2]!.click()
      await flush()
      expect(model.value).toBe('inbox')
    })

    it('a secondary mouse button does not start a drag', async () => {
      const { list, model, tabs } = mountTabs()
      await flush()
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30, button: 2 }))
      for (const x of [cx(1), cx(2)]) list.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 30 }))
      list.dispatchEvent(pointer('pointerup', { clientX: cx(2), clientY: 30 }))
      await flush()
      expect(model.value).toBe('home')
    })
  })
  describe('vertical', () => {
    const v = { orientation: 'vertical' }
    /** Centre y of row i, in list coordinates = client coordinates. */
    const cy = (i: number) => PAD + VH * i + VH / 2
    const key = async (k: string) => {
      ;(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
      await flush()
    }

    it('is a vertical tablist (aria-orientation) with inline icons by default, and concentric corners', async () => {
      const icon = '<svg viewBox="0 0 24 24"></svg>'
      const { w, list, root } = mountTabs({ ...v, items: items.map((i) => ({ ...i, icon })) })
      await flush()
      expect(list.getAttribute('aria-orientation')).toBe('vertical')
      expect(root().classList.contains('wk-glass-tabs--vertical')).toBe(true)
      expect(root().classList.contains('wk-glass-tabs--inline')).toBe(true)
      // bar radius = lens radius (half a 40 px row) + the 4 px padding, not a stadium
      expect(w.findComponent({ name: 'WGlass' }).props('radius')).toBe(24)
    })

    it('the bar radius follows the layout (31 for a stacked rail; a horizontal capsule stays round)', async () => {
      const a = mountTabs({ ...v, iconLayout: 'stacked' })
      await flush()
      expect(a.w.findComponent({ name: 'WGlass' }).props('radius')).toBe(31)
      const b = mountTabs()
      await flush()
      expect(b.w.findComponent({ name: 'WGlass' }).props('radius')).toBe(999)
      expect(b.list.getAttribute('aria-orientation')).toBeNull()
    })

    it('the lens rests on the selected row and moves down to a newly selected one', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { tabs, lensX, lensY, root } = mountTabs(v)
      await flush()
      expect(lensX()).toBe(PAD)
      expect(lensY()).toBe(PAD)
      expect(root().style.getPropertyValue('--_lw')).toBe(`${VW}px`)
      expect(root().style.getPropertyValue('--_lh')).toBe(`${VH}px`)
      tabs()[2]!.click()
      await flush()
      expect(lensY()).toBe(PAD + VH * 2)
      expect(lensX()).toBe(PAD)
    })

    it('↓/↑ select and wrap; ←/→ do nothing (in RTL too); Home / End', async () => {
      for (const rtl of [false, true]) {
        const { tabs, model } = mountTabs(v, { rtl })
        await flush()
        tabs()[0]!.focus()
        await key('ArrowDown')
        expect(model.value).toBe('explore')
        await key('ArrowRight')
        await key('ArrowLeft')
        expect(model.value).toBe('explore')
        await key('ArrowUp')
        await key('ArrowUp')
        expect(model.value).toBe('profile')
        await key('Home')
        expect(model.value).toBe('home')
        await key('End')
        expect(model.value).toBe('profile')
        mounted.splice(0).forEach((x) => x.unmount())
      }
    })

    it('drag the lens down onto another row and release to select it', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, tabs, model, lensY, root } = mountTabs(v)
      await flush()
      tabs()[0]!.focus()
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: 60, clientY: cy(0) }))
      for (let k = 1; k <= 6; k++) list.dispatchEvent(pointer('pointermove', { clientX: 60, clientY: cy(0) + ((cy(2) - cy(0)) * k) / 6 }))
      await flush()
      expect(root().classList.contains('wk-glass-tabs--dragging')).toBe(true)
      expect(lensY()).toBeCloseTo(PAD + VH * 2, 0)
      expect(model.value).toBe('home')
      list.dispatchEvent(pointer('pointerup', { clientX: 60, clientY: cy(2) }))
      await flush()
      expect(model.value).toBe('inbox')
      expect(document.activeElement).toBe(tabs()[2])
    })

    it('a sideways swipe is left to the page: nothing is selected and the lens returns', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { list, tabs, model, lensY, root } = mountTabs(v)
      await flush()
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: 60, clientY: cy(0), pointerType: 'touch' }))
      for (const x of [70, 90, 120]) list.dispatchEvent(pointer('pointermove', { clientX: x, clientY: cy(0) + 2, pointerType: 'touch' }))
      await flush()
      expect(root().classList.contains('wk-glass-tabs--pressed')).toBe(false)
      list.dispatchEvent(pointer('pointerup', { clientX: 120, clientY: cy(0) + 2, pointerType: 'touch' }))
      await flush()
      expect(model.value).toBe('home')
      expect(lensY()).toBe(PAD)
    })

    it('switching orientation at runtime moves the lens to the new axis and drags along it', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const orientation = ref<'horizontal' | 'vertical'>('horizontal')
      const model = ref<string | number>('inbox')
      const w = mount(
        defineComponent({
          setup: () => () =>
            h(WGlassTabs, { items, label: 'S', orientation: orientation.value, modelValue: model.value, 'onUpdate:modelValue': (x: string | number) => (model.value = x) }),
        }),
        { attachTo: document.body },
      )
      mounted.push(w)
      await flush()
      const root = w.find('.wk-glass-tabs').element as HTMLElement
      expect(parseFloat(root.style.getPropertyValue('--_lx'))).toBe(PAD + W * 2)
      orientation.value = 'vertical'
      await flush()
      await flush()
      expect(parseFloat(root.style.getPropertyValue('--_lx'))).toBe(PAD)
      expect(parseFloat(root.style.getPropertyValue('--_lt'))).toBe(PAD + VH * 2)
      const list = w.find('.wk-glass-tabs__list').element as HTMLElement
      list.getBoundingClientRect = () => ({ left: 0, top: 0, width: listW(list), height: listH(list), right: listW(list), bottom: listH(list), x: 0, y: 0, toJSON: () => ({}) })
      const tab = list.querySelectorAll<HTMLElement>('[role="tab"]')[2]!
      tab.dispatchEvent(pointer('pointerdown', { clientX: 60, clientY: cy(2) }))
      for (let k = 1; k <= 6; k++) list.dispatchEvent(pointer('pointermove', { clientX: 60, clientY: cy(2) + ((cy(0) - cy(2)) * k) / 6 }))
      list.dispatchEvent(pointer('pointerup', { clientX: 60, clientY: cy(0) }))
      await flush()
      expect(model.value).toBe('home')
    })

    it('CSS: the lens moves by transform on both axes (no per-frame top), and the vertical layout stacks rows', () => {
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8')
      expect(css).toContain('transform: translate(var(--_lx), var(--_lt)) scale(var(--_sx), var(--_sy));')
      expect(css).toContain('transform: translate(calc(var(--_lx) - var(--_grow)), calc(var(--_lt) - var(--_grow))) scale(var(--_gx), var(--_gy));')
      expect(css).not.toMatch(/top: var\(--_lt\)/)
      expect(css).toContain('.wk-glass-tabs--vertical { flex-direction: row; align-items: flex-start; }')
      expect(css).toContain('.wk-glass-tabs--vertical .wk-glass-tabs__list { touch-action: pan-x pinch-zoom; }')
    })
  })
})
