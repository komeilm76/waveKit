import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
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

describe('WTabs — icons', () => {
  const svg = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0Z"/></svg>'
  const withIcons = [
    { value: 'a', label: 'Alpha', icon: svg },
    { value: 'c', label: 'Gamma', icon: svg, badge: 2 },
  ]

  it('primary tabs stack icons above the label by default; the icon is hidden from AT and the name stays the label', () => {
    const w = mountTabs({ items: withIcons })
    expect(w.classes()).toContain('wk-tabs--icons-stacked')
    const tab = w.findAll('[role="tab"]')[0]!
    expect(tab.find('.wk-tabs__icon').attributes('aria-hidden')).toBe('true')
    expect(tab.find('.wk-tabs__icon svg').exists()).toBe(true)
    expect(tab.text()).toBe('Alpha')
    // The badge stays in the text row (so the indicator measures the label, not icon + label side by side).
    expect(w.findAll('[role="tab"]')[1]!.find('.wk-tabs__text .wk-tabs__badge').text()).toBe('2')
    w.unmount()
  })

  it('secondary tabs put icons inline; iconLayout overrides; no icons → no icon class', () => {
    const a = mountTabs({ items: withIcons, variant: 'secondary' })
    expect(a.classes()).toContain('wk-tabs--icons-inline')
    a.unmount()
    const b = mountTabs({ items: withIcons, iconLayout: 'inline' })
    expect(b.classes()).toContain('wk-tabs--icons-inline')
    b.unmount()
    const c = mountTabs()
    expect(c.classes().some((x) => x.startsWith('wk-tabs--icons-'))).toBe(false)
    c.unmount()
  })
})

describe('WTabs — lifecycle', () => {
  it('disconnects its ResizeObserver on unmount (no leak per mounted tab bar)', () => {
    const disconnect = vi.fn()
    const observe = vi.fn()
    const RO = vi.fn(function (this: { observe: unknown; disconnect: unknown }) {
      this.observe = observe
      this.disconnect = disconnect
    })
    vi.stubGlobal('ResizeObserver', RO)
    try {
      const w = mountTabs()
      expect(observe).toHaveBeenCalledTimes(1)
      w.unmount()
      expect(disconnect).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
