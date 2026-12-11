import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WGlassTabs from '../../src/components/WGlassTabs/WGlassTabs.vue'
import type { TabItem } from '../../src/components/WTabs/types.ts'
import { pointer, setMedia } from '../helpers.ts'

/*
 * jsdom has no layout: tabs are given the iOS tab bar geometry (76 × 54 items, 4 px inset, so a
 * 4-tab bar is 312 px wide) through offset* getters, mirrored in RTL like a real flex row.
 */
const W = 76
const PAD = 4
const tabIndex = (el: HTMLElement) => [...el.parentElement!.querySelectorAll(':scope > .wk-glass-tabs__tab')].indexOf(el)
const isRtl = (el: HTMLElement) => el.closest('[dir]')?.getAttribute('dir') === 'rtl'
const descriptors = ['offsetLeft', 'offsetWidth', 'offsetHeight', 'offsetTop', 'clientWidth', 'clientHeight'] as const
const saved: Partial<Record<(typeof descriptors)[number], PropertyDescriptor | undefined>> = {}
beforeAll(() => {
  for (const k of descriptors) saved[k] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k) ?? Object.getOwnPropertyDescriptor(Element.prototype, k)
  const def = (k: (typeof descriptors)[number], get: (el: HTMLElement) => number) =>
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get() { return get(this as HTMLElement) } })
  def('offsetLeft', (el) => {
    if (!el.classList.contains('wk-glass-tabs__tab')) return 0
    const n = el.parentElement!.querySelectorAll(':scope > .wk-glass-tabs__tab').length
    const i = tabIndex(el)
    return PAD + W * (isRtl(el) ? n - 1 - i : i)
  })
  def('offsetWidth', (el) => (el.classList.contains('wk-glass-tabs__tab') ? W : el.classList.contains('wk-glass-tabs__list') ? listW(el) : 0))
  def('offsetHeight', (el) => (el.classList.contains('wk-glass-tabs__tab') ? 54 : 0))
  def('offsetTop', (el) => (el.classList.contains('wk-glass-tabs__tab') ? PAD : 0))
  def('clientWidth', (el) => (el.classList.contains('wk-glass-tabs__list') ? listW(el) : 0))
  def('clientHeight', (el) => (el.classList.contains('wk-glass-tabs__list') ? 62 : 0))
})
afterAll(() => {
  for (const k of descriptors) {
    const d = saved[k]
    if (d) Object.defineProperty(HTMLElement.prototype, k, d)
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k]
  }
})
function listW(list: HTMLElement) {
  return PAD * 2 + W * list.querySelectorAll(':scope > .wk-glass-tabs__tab').length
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
  list.getBoundingClientRect = () => ({ left: 0, top: 0, width: listW(list), height: 62, right: listW(list), bottom: 62, x: 0, y: 0, toJSON: () => ({}) })
  const tabs = () => w.findAll<HTMLButtonElement>('[role="tab"]').map((t) => t.element)
  const root = () => w.find('.wk-glass-tabs').element as HTMLElement
  const lensX = () => parseFloat(root().style.getPropertyValue('--_lx'))
  return { w, model, changes, list, tabs, root, lensX }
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
      const i = css.indexOf(`${sel} {`)
      expect(i, sel).toBeGreaterThan(-1)
      return css.slice(i, css.indexOf('}', i))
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
    it('the lifted bubble casts its shadow from a sibling: the lens is masked (feathered), which would clip its own', () => {
      expect(rule('.wk-glass-tabs__lens.wk-glass')).toMatch(/box-shadow:\s*none/)
      expect(rule('.wk-glass-tabs__shadow')).toMatch(/box-shadow:\s*0 6px 16px -6px rgb\(0 0 0 \/ calc\(var\(--_lift\) \* 0\.4\)\)/)
      // drawn where the lens is drawn: the resting-geometry rule shared with the pill
      expect(rule('.wk-glass-tabs__pill, .wk-glass-tabs__shadow, .wk-glass-tabs__lens')).toMatch(/transform:\s*translateX\(var\(--_lx\)\) scale\(var\(--_sx\), var\(--_sy\)\)/)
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
      expect(v('--_grow')).toBe('8px')
      expect(parseFloat(v('--_gx'))).toBeCloseTo(W / (W + 16), 4) // at rest: scaled down to the tab
      expect(parseFloat(v('--_gy'))).toBeCloseTo(54 / (54 + 16), 4)
      tabs()[0]!.dispatchEvent(pointer('pointerdown', { clientX: cx(0), clientY: 30, pointerType: 'touch' }))
      await new Promise((r) => setTimeout(r, 700))
      expect(parseFloat(v('--_lift'))).toBeCloseTo(1, 2)
      expect(parseFloat(v('--_gx'))).toBeCloseTo(1, 2)
      expect(parseFloat(v('--_gy'))).toBeCloseTo(1, 2)
      // The pill and the clip keep the old geometry: the tab grown by 8 px a side.
      expect(parseFloat(v('--_sx'))).toBeCloseTo((W + 16) / W, 2)
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-tabs.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const lens = css.match(/\}\s*\.wk-glass-tabs__lens\s*\{([^}]*)\}/)![1]!
      expect(lens).toMatch(/inline-size:\s*calc\(var\(--_lw\) \+ 2 \* var\(--_grow\)\)/)
      expect(lens).toMatch(/block-size:\s*calc\(var\(--_lh\) \+ 2 \* var\(--_grow\)\)/)
      expect(lens).toMatch(/top:\s*calc\(var\(--_lt\) - var\(--_grow\)\)/)
      expect(lens).toMatch(/transform:\s*translateX\(calc\(var\(--_lx\) - var\(--_grow\)\)\) scale\(var\(--_gx\), var\(--_gy\)\)/)
    })

    it('under reduced motion the lens never grows, so it is laid out at the tab size (scale 1)', async () => {
      setMedia('(prefers-reduced-motion: reduce)', true)
      const { root } = mountTabs()
      await flush()
      expect(root().style.getPropertyValue('--_grow')).toBe('0px')
      expect(parseFloat(root().style.getPropertyValue('--_gx'))).toBe(1)
      expect(parseFloat(root().style.getPropertyValue('--_gy'))).toBe(1)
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
})
