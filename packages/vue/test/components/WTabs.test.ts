import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import WTabs from '../../src/components/WTabs/WTabs.vue'

const items = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta', disabled: true },
  { value: 'c', label: 'Gamma' },
]

const mountTabs = (props: Record<string, unknown> = {}) => {
  const w: VueWrapper<InstanceType<typeof WTabs>> = mount(WTabs, {
    attachTo: document.body,
    props: { items, modelValue: 'a', ...props, 'onUpdate:modelValue': (v: string | number | undefined): void => void w.setProps({ modelValue: v }) },
    slots: { default: ({ item }: { item: { label: string } }) => h('p', `Panel ${item.label}`) },
  })
  return w
}

describe('WTabs', () => {
  it('renders tablist / tab / tabpanel wiring', () => {
    const w = mountTabs()
    const tabs = w.findAll('[role="tab"]')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    const panel = w.get('[role="tabpanel"]')
    expect(panel.attributes('aria-labelledby')).toBe(tabs[0]!.attributes('id'))
    expect(panel.text()).toContain('Panel Alpha')
    expect(tabs[0]!.attributes('aria-controls')).toBe(panel.attributes('id'))
  })

  it('omits aria-controls when no panel is rendered (no dangling id reference)', () => {
    const w = mount(WTabs, { props: { items, modelValue: 'a' } })
    expect(w.find('[role="tabpanel"]').exists()).toBe(false)
    expect(w.get('[role="tab"]').attributes('aria-controls')).toBeUndefined()
    w.unmount()
  })

  it('roving tabindex: only the selected tab is tabbable', () => {
    const w = mountTabs()
    expect(w.findAll('[role="tab"]').map((t) => t.attributes('tabindex'))).toEqual(['0', '-1', '-1'])
  })

  it('ArrowRight skips disabled tabs and wraps', async () => {
    const w = mountTabs()
    await w.findAll('[role="tab"]')[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toBe('c')
    await w.findAll('[role="tab"]')[2]!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toBe('a')
  })

  it('Home / End', async () => {
    const w = mountTabs()
    await w.findAll('[role="tab"]')[0]!.trigger('keydown', { key: 'End' })
    expect(w.props('modelValue')).toBe('c')
    await w.findAll('[role="tab"]')[2]!.trigger('keydown', { key: 'Home' })
    expect(w.props('modelValue')).toBe('a')
  })

  it('manual activation moves focus but selects only on Enter', async () => {
    const w = mountTabs({ activation: 'manual' })
    const tabs = w.findAll('[role="tab"]')
    await tabs[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toBe('a')
    expect(document.activeElement).toBe(tabs[2]!.element)
    await tabs[2]!.trigger('keydown', { key: 'Enter' })
    expect(w.props('modelValue')).toBe('c')
  })

  it('clicking a disabled tab does nothing', async () => {
    const w = mountTabs()
    await w.findAll('[role="tab"]')[1]!.trigger('click')
    expect(w.props('modelValue')).toBe('a')
  })

  it('touch swipe on the panel selects the next tab', async () => {
    const w = mountTabs()
    const panel = w.get('[role="tabpanel"]').element
    panel.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, clientY: 10, pointerType: 'touch', bubbles: true }))
    panel.dispatchEvent(new PointerEvent('pointerup', { clientX: 80, clientY: 14, pointerType: 'touch', bubbles: true }))
    await w.vm.$nextTick()
    expect(w.props('modelValue')).toBe('c')
  })

  it('mouse drags never swipe (text selection stays possible)', async () => {
    const w = mountTabs()
    const panel = w.get('[role="tabpanel"]').element
    panel.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, clientY: 10, pointerType: 'mouse', bubbles: true }))
    panel.dispatchEvent(new PointerEvent('pointerup', { clientX: 20, clientY: 10, pointerType: 'mouse', bubbles: true }))
    await w.vm.$nextTick()
    expect(w.props('modelValue')).toBe('a')
  })
})
