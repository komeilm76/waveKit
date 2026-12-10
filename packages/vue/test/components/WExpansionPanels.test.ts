import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import WExpansionPanel from '../../src/components/WExpansionPanel/WExpansionPanel.vue'
import WExpansionPanels from '../../src/components/WExpansionPanels/WExpansionPanels.vue'
import type { ExpansionPanelValue } from '../../src/components/WExpansionPanels/context.ts'

type Model = ExpansionPanelValue | ExpansionPanelValue[] | null

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function group(props: Record<string, unknown> = {}, initial: Model = null, panels: { value: string; disabled?: boolean }[] = [{ value: 'a' }, { value: 'b' }, { value: 'c' }]) {
  const model = ref<Model>(initial)
  const changes: Model[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          WExpansionPanels,
          { ...props, modelValue: model.value, 'onUpdate:modelValue': (v: Model) => (model.value = v), onChange: (v: Model) => changes.push(v) },
          () => panels.map((p) => h(WExpansionPanel, { key: p.value, value: p.value, title: `Panel ${p.value}`, disabled: p.disabled }, () => `Body ${p.value}`)),
        ),
    }),
    { attachTo: document.body },
  )
  const headers = () => w.findAll('.wk-expansion-panel__header')
  const expanded = () => headers().map((b) => b.attributes('aria-expanded'))
  return { w, model, changes, headers, expanded }
}

describe('WExpansionPanel — semantics', () => {
  it('a header button inside a heading controls a labelled region (WAI-ARIA accordion)', () => {
    const { w } = group({}, 'a')
    const panel = w.find('.wk-expansion-panel')
    const heading = panel.find('.wk-expansion-panel__heading')
    expect(heading.element.tagName).toBe('H3')
    const button = heading.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-expanded')).toBe('true')
    const region = panel.get('[role="region"]')
    expect(button.attributes('aria-controls')).toBe(region.attributes('id'))
    expect(region.attributes('aria-labelledby')).toBe(button.attributes('id'))
    expect(region.text()).toBe('Body a')
  })

  it('heading-level sets the heading element', () => {
    const { w } = group({ headingLevel: 2 })
    expect(w.findAll('h2.wk-expansion-panel__heading')).toHaveLength(3)
  })

  it('collapsed content stays rendered (state survives, SSR has it) and is marked closed', () => {
    const { w } = group({}, null)
    expect(w.text()).toContain('Body b')
    expect(w.findAll('.wk-expansion-panel--open')).toHaveLength(0)
  })

  it('ids are unique across panels', () => {
    const { w } = group()
    const ids = w.findAll('[id]').map((e) => e.attributes('id'))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('WExpansionPanels — toggling', () => {
  it('single: opening a panel closes the open one; clicking the open one closes it', async () => {
    const { headers, expanded, model, changes } = group({}, 'a')
    await headers()[1]!.trigger('click')
    expect(model.value).toBe('b')
    expect(expanded()).toEqual(['false', 'true', 'false'])
    await headers()[1]!.trigger('click')
    expect(model.value).toBeNull()
    expect(expanded()).toEqual(['false', 'false', 'false'])
    expect(changes).toEqual(['b', null])
  })

  it('multiple: panels open independently and the model is an array', async () => {
    const { headers, expanded, model } = group({ multiple: true }, [])
    await headers()[0]!.trigger('click')
    await headers()[2]!.trigger('click')
    expect(model.value).toEqual(['a', 'c'])
    expect(expanded()).toEqual(['true', 'false', 'true'])
    await headers()[0]!.trigger('click')
    expect(model.value).toEqual(['c'])
  })

  it('mandatory: the open panel cannot be collapsed and reports aria-disabled; others still switch', async () => {
    const { headers, model, changes } = group({ mandatory: true }, 'a')
    expect(headers()[0]!.attributes('aria-disabled')).toBe('true')
    expect(headers()[1]!.attributes('aria-disabled')).toBeUndefined()
    await headers()[0]!.trigger('click')
    expect(model.value).toBe('a')
    expect(changes).toEqual([])
    await headers()[1]!.trigger('click')
    expect(model.value).toBe('b')
    expect(headers()[0]!.attributes('aria-disabled')).toBeUndefined()
    expect(headers()[1]!.attributes('aria-disabled')).toBe('true')
  })

  it('a disabled panel (or group) does not toggle and its header is natively disabled', async () => {
    const { headers, model } = group({}, null, [{ value: 'a' }, { value: 'b', disabled: true }])
    expect(headers()[1]!.attributes('disabled')).toBeDefined()
    await headers()[1]!.trigger('click')
    expect(model.value).toBeNull()
    const g = group({ disabled: true })
    expect(g.headers().every((b) => b.attributes('disabled') !== undefined)).toBe(true)
  })

  it('the panel toggle event reports the new state inside a controlled group', async () => {
    const toggles: boolean[] = []
    const model = ref<Model>(null)
    const w = mount(defineComponent({
      setup: () => () => h(WExpansionPanels, { modelValue: model.value, 'onUpdate:modelValue': (v: Model) => (model.value = v) }, () => [h(WExpansionPanel, { value: 'a', title: 'A', onToggle: (o: boolean) => toggles.push(o) })]),
    }))
    await w.get('button').trigger('click')
    await w.get('button').trigger('click')
    expect(toggles).toEqual([true, false])
  })

  it('reacts to external model changes', async () => {
    const { expanded, model } = group({ multiple: true }, [])
    model.value = ['b']
    await nextTick()
    expect(expanded()).toEqual(['false', 'true', 'false'])
  })

  it('panels without a value get distinct auto keys', async () => {
    const model = ref<Model>(null)
    const w = mount(defineComponent({
      setup: () => () => h(WExpansionPanels, { modelValue: model.value, 'onUpdate:modelValue': (v: Model) => (model.value = v) }, () => [h(WExpansionPanel, { title: 'One' }), h(WExpansionPanel, { title: 'Two' })]),
    }))
    const hs = w.findAll('.wk-expansion-panel__header')
    await hs[1]!.trigger('click')
    expect(typeof model.value).toBe('string')
    expect(hs.map((b) => b.attributes('aria-expanded'))).toEqual(['false', 'true'])
  })
})

describe('WExpansionPanels — keyboard (WAI-ARIA accordion)', () => {
  it('↑/↓ move between headers (wrapping, skipping disabled), Home/End jump', async () => {
    const { headers } = group({}, null, [{ value: 'a' }, { value: 'b', disabled: true }, { value: 'c' }, { value: 'd' }])
    const el = () => headers().map((b) => b.element as HTMLButtonElement)
    el()[0]!.focus()
    await headers()[0]!.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(el()[2])
    await headers()[2]!.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(el()[0])
    await headers()[0]!.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(el()[3])
    await headers()[3]!.trigger('keydown', { key: 'Home' })
    expect(document.activeElement).toBe(el()[0])
    await headers()[0]!.trigger('keydown', { key: 'End' })
    expect(document.activeElement).toBe(el()[3])
  })

  it('arrow keys inside panel content are left alone', async () => {
    const w = mount(defineComponent({
      setup: () => () => h(WExpansionPanels, { modelValue: 'a' }, () => [h(WExpansionPanel, { value: 'a', title: 'A' }, () => h('input', { class: 'inner' })), h(WExpansionPanel, { value: 'b', title: 'B' })]),
    }), { attachTo: document.body })
    const input = w.get('input.inner')
    ;(input.element as HTMLInputElement).focus()
    const e = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    input.element.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input.element)
  })

  it('nested groups keep their own header navigation', async () => {
    const w = mount(defineComponent({
      setup: () => () =>
        h(WExpansionPanels, { modelValue: 'outer1' }, () => [
          h(WExpansionPanel, { value: 'outer1', title: 'Outer 1' }, () =>
            h(WExpansionPanels, null, () => [h(WExpansionPanel, { value: 'in1', title: 'Inner 1' }), h(WExpansionPanel, { value: 'in2', title: 'Inner 2' })]),
          ),
          h(WExpansionPanel, { value: 'outer2', title: 'Outer 2' }),
        ]),
    }), { attachTo: document.body })
    const byText = (t: string) => w.findAll('.wk-expansion-panel__header').find((b) => b.text().includes(t))!
    ;(byText('Inner 1').element as HTMLElement).focus()
    await byText('Inner 1').trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(byText('Inner 2').element)
    ;(byText('Outer 1').element as HTMLElement).focus()
    await byText('Outer 1').trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(byText('Outer 2').element)
  })
})

describe('WExpansionPanel — standalone and layout', () => {
  it('standalone: v-model:open, toggle event, own variant surface', async () => {
    const w = mount(WExpansionPanel, { props: { title: 'Details', variant: 'outlined' as const, open: false, 'onUpdate:open': (v: boolean) => w.setProps({ open: v }) }, slots: { default: 'Body' } })
    expect(w.classes()).toContain('wk-expansion-panel--outlined')
    await w.get('button').trigger('click')
    expect(w.emitted('toggle')?.[0]).toEqual([true])
    expect(w.get('button').attributes('aria-expanded')).toBe('true')
    expect(w.classes()).toContain('wk-expansion-panel--open')
  })

  it('connected groups draw one surface; separated panels draw their own', () => {
    const c = group({ variant: 'filled' })
    expect(c.w.find('.wk-expansion-panels').classes()).toEqual(expect.arrayContaining(['wk-expansion-panels--connected', 'wk-expansion-panels--filled']))
    expect(c.w.find('.wk-expansion-panel--filled').exists()).toBe(false)
    const s = group({ variant: 'filled', layout: 'separated' })
    expect(s.w.find('.wk-expansion-panels').classes()).not.toContain('wk-expansion-panels--filled')
    expect(s.w.findAll('.wk-expansion-panel--filled')).toHaveLength(3)
  })

  it('renders subtitle, icon and actions slots only when given', () => {
    const w = mount(WExpansionPanel, { props: { title: 'T', subtitle: 'S' }, slots: { icon: '<svg />', actions: '<button>Save</button>' } })
    expect(w.get('.wk-expansion-panel__subtitle').text()).toBe('S')
    expect(w.find('.wk-expansion-panel__icon').attributes('aria-hidden')).toBe('true')
    expect(w.get('.wk-expansion-panel__actions').text()).toBe('Save')
    expect(w.find('.wk-expansion-panel__body').exists()).toBe(false)
    const bare = mount(WExpansionPanel, { props: { title: 'T' } })
    expect(bare.find('.wk-expansion-panel__subtitle').exists()).toBe(false)
    expect(bare.find('.wk-expansion-panel__icon').exists()).toBe(false)
  })

  it('server-renders and hydrates without mismatches', async () => {
    const make = () => createSSRApp(defineComponent({
      render: () => h(WExpansionPanels, { modelValue: 'b' }, () => [h(WExpansionPanel, { value: 'a', title: 'A' }, () => 'Body A'), h(WExpansionPanel, { value: 'b', title: 'B', subtitle: 'Sub' }, () => 'Body B')]),
    }))
    const html = await renderToString(make())
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('Body A')
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = html
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = make()
    app.mount(container)
    await nextTick()
    expect([...warn.mock.calls, ...error.mock.calls].map((c) => String(c[0])).filter((m) => /hydrat|mismatch/i.test(m))).toEqual([])
    app.unmount()
  })
})

describe('WExpansionPanel — focus when the content collapses', () => {
  it('a Cancel button inside the content that closes the panel hands focus to its header', async () => {
    const open = ref(true)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WExpansionPanel, { title: 'Settings', open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, {
            default: () => 'Body',
            actions: () => h('button', { class: 'cancel', onClick: () => (open.value = false) }, 'Cancel'),
          }),
      }),
      { attachTo: document.body },
    )
    const cancel = w.get('.cancel')
    ;(cancel.element as HTMLElement).focus()
    await cancel.trigger('click')
    expect(w.get('.wk-expansion-panel__header').attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(w.get('.wk-expansion-panel__header').element)
    w.unmount()
  })

  it('opening another panel (single mode) moves focus out of the one closing, to its header', async () => {
    const { w, model } = group({}, 'a', [{ value: 'a' }, { value: 'b' }])
    const body = w.findAll('.wk-expansion-panel__body')[0]!.element as HTMLElement
    body.tabIndex = 0
    body.focus()
    model.value = 'b'
    await nextTick()
    expect(document.activeElement).toBe(w.findAll('.wk-expansion-panel__header')[0]!.element)
    w.unmount()
  })
})
