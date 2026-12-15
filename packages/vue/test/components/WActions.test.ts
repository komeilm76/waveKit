import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import type { ButtonGroupValue } from '../../src/components/WButtonGroup/types.ts'
import WFab from '../../src/components/WFab/WFab.vue'
import WFabMenu from '../../src/components/WFabMenu/WFabMenu.vue'
import WSplitButton from '../../src/components/WSplitButton/WSplitButton.vue'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const flush = async () => {
  await nextTick()
  await nextTick()
}
const svg = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'

describe('WButtonGroup', () => {
  const items = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'bold', icon: svg, ariaLabel: 'Bold' },
  ]
  function setup(props: Record<string, unknown>, initial: ButtonGroupValue | ButtonGroupValue[] | null = null) {
    const v = ref(initial)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WButtonGroup, { items, label: 'View', modelValue: v.value, 'onUpdate:modelValue': (x: typeof v.value) => (v.value = x), ...props }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    return { w, v, btns: () => w.findAll('button') }
  }

  it('is a labelled group; no selection means no aria-pressed', () => {
    const { w, btns } = setup({})
    expect(w.find('[role="group"]').attributes('aria-label')).toBe('View')
    expect(btns()[0]!.attributes('aria-pressed')).toBeUndefined()
    expect(btns()[3]!.attributes('aria-label')).toBe('Bold')
    expect(btns()[3]!.classes()).toContain('wk-button--icon')
  })

  it('icon-only items render no empty label (it added a flex gap that pushed the icon off-centre)', () => {
    const { btns } = setup({})
    expect(btns()[3]!.find('.wk-button__label').exists()).toBe(false)
    expect(btns()[0]!.find('.wk-button__label').text()).toBe('Day')
  })

  it('single select toggles; mandatory keeps one selected; selected becomes filled', async () => {
    const { v, btns, w } = setup({ select: 'single', variant: 'connected' }, 'day')
    expect(btns()[0]!.attributes('aria-pressed')).toBe('true')
    expect(btns()[0]!.classes()).toContain('wk-button--filled')
    expect(btns()[0]!.classes()).toContain('wk-button--selected')
    expect(btns()[1]!.classes()).toContain('wk-button--tonal')
    await btns()[1]!.trigger('click')
    expect(v.value).toBe('week')
    await btns()[1]!.trigger('click')
    expect(v.value).toBeNull()
    await w.setProps({})
    mounted.splice(0).forEach((x) => x.unmount())
    const m = setup({ select: 'single', mandatory: true }, 'day')
    await m.btns()[0]!.trigger('click')
    expect(m.v.value).toBe('day')
  })

  it('multiple select keeps item order', async () => {
    const { v, btns } = setup({ select: 'multiple' }, [])
    await btns()[2]!.trigger('click')
    await btns()[0]!.trigger('click')
    expect(v.value).toEqual(['day', 'month'])
    await btns()[2]!.trigger('click')
    expect(v.value).toEqual(['day'])
    expect(btns()[0]!.attributes('aria-pressed')).toBe('true')
    expect(btns()[2]!.attributes('aria-pressed')).toBe('false')
  })

  it('pressing marks the button so neighbours can yield (data-pressed)', async () => {
    const { btns } = setup({ variant: 'standard' })
    btns()[1]!.element.dispatchEvent(pointer('pointerdown'))
    await nextTick()
    expect(btns()[1]!.attributes('data-pressed')).toBe('')
    btns()[1]!.element.dispatchEvent(pointer('pointerup'))
    await nextTick()
    expect(btns()[1]!.attributes('data-pressed')).toBeUndefined()
  })
})

describe('WSplitButton', () => {
  it('loading: the main action spins in place and swallows clicks; the menu stays available', async () => {
    const clicks: number[] = []
    const w = mount(WSplitButton, { props: { label: 'Send', items: [{ value: 'draft', label: 'Draft' }], loading: true, loadingLabel: 'Sending', onClick: () => clicks.push(1) } })
    const main = w.get('.wk-split-button__main')
    expect(main.attributes('aria-busy')).toBe('true')
    expect(main.find('.wk-button__spinner').exists()).toBe(true)
    await main.trigger('click')
    expect(clicks).toEqual([])
    // The menu activator is NOT disabled by loading (inspect the draft while sending).
    expect(w.get('.wk-split-button__toggle').attributes('aria-disabled')).toBeUndefined()
  })

  it('primary click and menu selection are separate; toggle exposes menu state', async () => {
    const events: string[] = []
    const w = mount(WSplitButton, {
      props: {
        label: 'Send',
        items: [
          { value: 'later', label: 'Schedule send' },
          { value: 'draft', label: 'Save draft' },
        ],
        onClick: () => events.push('click'),
        onSelect: (v: string | number) => events.push(`select:${v}`),
      },
      attachTo: document.body,
    })
    mounted.push(w)
    const [main, toggle] = w.findAll('button')
    expect(main!.text()).toBe('Send')
    expect(toggle!.attributes('aria-label')).toBe('More options')
    expect(toggle!.attributes('aria-haspopup')).toBe('menu')
    expect(toggle!.attributes('aria-expanded')).toBe('false')
    await main!.trigger('click')
    await toggle!.trigger('click')
    await flush()
    expect(toggle!.attributes('aria-expanded')).toBe('true')
    expect(w.classes()).toContain('wk-split-button--open')
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((e) => e.textContent?.includes('Save draft'))!
    item.click()
    await flush()
    expect(events).toEqual(['click', 'select:draft'])
    expect(w.classes()).not.toContain('wk-split-button--open')
  })
})

describe('WFab', () => {
  it('icon FAB needs a label for its name; extended FAB shows the label', () => {
    const a = mount(WFab, { props: { icon: svg, label: 'Compose', extended: false } }).find('.wk-fab')
    expect(a.attributes('aria-label')).toBe('Compose')
    expect(a.classes()).toContain('wk-fab--collapsed')
    expect(a.find('.wk-fab__label-track').attributes('aria-hidden')).toBe('true')
    const b = mount(WFab, { props: { icon: svg, label: 'Compose' } }).find('.wk-fab')
    expect(b.attributes('aria-label')).toBeUndefined()
    expect(b.text()).toBe('Compose')
    expect(b.classes()).toContain('wk-fab--extended')
    expect(b.classes()).not.toContain('wk-fab--collapsed')
  })

  it('sizes, colours, link mode, disabled', async () => {
    const w = mount(WFab, { props: { icon: svg, size: 'xl', color: 'tertiary', href: '/new' }, attrs: { 'aria-label': 'New' } }).find('.wk-fab')
    expect(w.attributes('aria-label')).toBe('New')
    expect(w.element.tagName).toBe('A')
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-fab--xl', 'wk-fab--tertiary']))
    const clicks: number[] = []
    const d = mount(WFab, { props: { icon: svg, disabled: true, onClick: () => clicks.push(1) }, attrs: { 'aria-label': 'x' } }).find('.wk-fab')
    await d.trigger('click')
    expect(clicks).toEqual([])
    expect(d.attributes('aria-disabled')).toBe('true')
  })

  it('loading: spinner in place of the icon, aria-busy, clicks inert, size unchanged', async () => {
    const clicks: number[] = []
    const w = mount(WFab, { props: { icon: svg, loading: true, loadingLabel: 'Sending', onClick: () => clicks.push(1) }, attrs: { 'aria-label': 'Send' } }).find('.wk-fab')
    expect(w.attributes('aria-busy')).toBe('true')
    expect(w.classes()).toContain('wk-fab--loading')
    expect(w.find('.wk-fab__spinner').exists()).toBe(true)
    expect(w.find('.wk-fab__spinner').text()).toContain('Sending')
    await w.trigger('click')
    expect(clicks).toEqual([])
    // Not loading: no spinner, no aria-busy.
    const idle = mount(WFab, { props: { icon: svg } }).find('.wk-fab')
    expect(idle.find('.wk-fab__spinner').exists()).toBe(false)
    expect(idle.attributes('aria-busy')).toBeUndefined()
  })

  it('the shared routing contract: `to` renders a router link (or an <a> for a string without a router), disabled navigates nowhere', async () => {
    // No router is registered here: a string `to` falls back to an `<a href>`.
    const a = mount(WFab, { props: { icon: svg, to: '/new' }, attrs: { 'aria-label': 'New' } }).find('.wk-fab')
    expect(a.element.tagName).toBe('A')
    expect(a.attributes('href')).toBe('/new')
    // Disabled: the link keeps its semantics but loses its target and is focusable again.
    const d = mount(WFab, { props: { icon: svg, to: '/new', disabled: true }, attrs: { 'aria-label': 'x' } }).find('.wk-fab')
    expect(d.element.tagName).toBe('A')
    expect(d.attributes('href')).toBeUndefined()
    expect(d.attributes('role')).toBe('link')
    expect(d.attributes('tabindex')).toBe('0')
  })

  it('collapses while scrolling down when collapseOnScroll', async () => {
    const scroller = document.createElement('div')
    document.body.appendChild(scroller)
    const w = mount(WFab, { props: { icon: svg, label: 'Compose', collapseOnScroll: true, scrollTarget: scroller }, attachTo: document.body })
    mounted.push(w)
    scroller.scrollTop = 300
    scroller.dispatchEvent(new Event('scroll'))
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    await nextTick()
    expect(w.find('.wk-fab').classes()).toContain('wk-fab--collapsed')
    expect(w.find('.wk-fab').attributes('aria-label')).toBe('Compose')
  })

  it('visible=false removes it', async () => {
    const w = mount(WFab, { props: { icon: svg, visible: true }, attrs: { 'aria-label': 'x' } })
    await w.setProps({ visible: false })
    await flush()
    expect(w.find('.wk-fab').exists()).toBe(false)
  })
})

describe('WFabMenu', () => {
  function setup() {
    const selected: Array<string | number> = []
    const w = mount(WFabMenu, {
      props: {
        label: 'Create',
        items: [
          { value: 'doc', label: 'Document' },
          { value: 'sheet', label: 'Spreadsheet' },
          { value: 'off', label: 'Slides', disabled: true },
        ],
        onSelect: (v: string | number) => selected.push(v),
      },
      attachTo: document.body,
    })
    mounted.push(w)
    const fab = () => w.find<HTMLButtonElement>('.wk-fab')
    return { w, fab, selected }
  }

  it('toggle button controls the action list', async () => {
    const { w, fab } = setup()
    expect(fab().attributes('aria-expanded')).toBe('false')
    expect(fab().attributes('aria-label')).toBe('Create')
    const list = w.find('ul')
    expect(fab().attributes('aria-controls')).toBe(list.attributes('id'))
    expect(list.attributes('hidden')).toBeDefined()
    expect(w.findAll('.wk-fab-menu__item').every((b) => b.attributes('tabindex') === '-1')).toBe(true)
    await fab().trigger('click')
    expect(fab().attributes('aria-expanded')).toBe('true')
    expect(list.attributes('hidden')).toBeUndefined()
    expect(w.findAll('.wk-fab-menu__item')[0]!.attributes('tabindex')).toBe('0')
  })

  it('choosing an action emits select, closes and refocuses the FAB; disabled does nothing', async () => {
    const { w, fab, selected } = setup()
    await fab().trigger('click')
    await w.findAll('.wk-fab-menu__item')[2]!.trigger('click')
    expect(selected).toEqual([])
    await w.findAll('.wk-fab-menu__item')[1]!.trigger('click')
    expect(selected).toEqual(['sheet'])
    expect(fab().attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(fab().element)
  })

  it('Esc and outside press close it', async () => {
    const { fab } = setup()
    await fab().trigger('click')
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(fab().attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(fab().element)
    await fab().trigger('click')
    await flush()
    document.body.dispatchEvent(pointer('pointerdown'))
    await flush()
    expect(fab().attributes('aria-expanded')).toBe('false')
  })
  it('folding back, the actions take no clicks: a second tap on one does not choose it again', async () => {
    const { w, fab, selected } = setup()
    await fab().trigger('click')
    await w.findAll('.wk-fab-menu__item')[0]!.trigger('click')
    await w.findAll('.wk-fab-menu__item')[0]!.trigger('click') // still on screen, fading out
    expect(selected).toEqual(['doc'])
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/fab-menu.css'), 'utf8')
    expect(css).toMatch(/\.wk-fab-menu__list\[hidden\] \.wk-fab-menu__item \{ pointer-events: none; \}/)
  })
})
