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

  it('the tablist is NAMED by default (the pagination\u2019s convention — a landmark without a name gives no context)', () => {
    const w = mountTabs()
    expect(w.get('[role="tablist"]').attributes('aria-label')).toBe('Tabs')
    const custom = mountTabs({ label: 'Sections' })
    expect(custom.get('[role="tablist"]').attributes('aria-label')).toBe('Sections')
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

  it('vertical: aria-orientation, ↓/↑ move (skipping disabled, wrapping), ←/→ are left alone', async () => {
    const w = mountTabs({ orientation: 'vertical' })
    expect(w.find('[role="tablist"]').attributes('aria-orientation')).toBe('vertical')
    expect(w.find('.wk-tabs').classes()).toContain('wk-tabs--vertical')
    const tabs = () => w.findAll('[role="tab"]')
    await tabs()[0]!.trigger('keydown', { key: 'ArrowDown' })
    expect(w.props('modelValue')).toBe('c')
    await tabs()[2]!.trigger('keydown', { key: 'ArrowDown' })
    expect(w.props('modelValue')).toBe('a')
    await tabs()[0]!.trigger('keydown', { key: 'ArrowUp' })
    expect(w.props('modelValue')).toBe('c')
    const ev = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })
    tabs()[2]!.element.dispatchEvent(ev)
    expect(w.props('modelValue')).toBe('c')
    expect(ev.defaultPrevented).toBe(false)
    // …and a horizontal bar ignores ↑/↓ (they scroll the page).
    const hz = mountTabs()
    expect(hz.find('[role="tablist"]').attributes('aria-orientation')).toBeUndefined()
    await hz.findAll('[role="tab"]')[0]!.trigger('keydown', { key: 'ArrowDown' })
    expect(hz.props('modelValue')).toBe('a')
    w.unmount(); hz.unmount()
  })

  it('vertical in RTL: ↓ still moves forward (the vertical axis never mirrors); horizontal → does mirror', async () => {
    // three enabled tabs, so forward (→ b) and backward (wraps → c) differ
    const three = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]
    const w = mountTabs({ orientation: 'vertical', items: three })
    ;(w.find('[role="tablist"]').element as HTMLElement).style.direction = 'rtl'
    await w.findAll('[role="tab"]')[0]!.trigger('keydown', { key: 'ArrowDown' })
    expect(w.props('modelValue')).toBe('b')
    const hz = mountTabs({ items: three })
    ;(hz.find('[role="tablist"]').element as HTMLElement).style.direction = 'rtl'
    await hz.findAll('[role="tab"]')[0]!.trigger('keydown', { key: 'ArrowLeft' })
    expect(hz.props('modelValue')).toBe('b')
    w.unmount(); hz.unmount()
  })

  it('vertical: the indicator is placed from offsetTop/offsetHeight (top/bottom vars), primary hugs the label height', async () => {
    const proto = HTMLElement.prototype
    const spies = [
      vi.spyOn(proto, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
        return this.getAttribute('role') === 'tab' ? [...this.parentElement!.children].indexOf(this) * 48 : 0
      }),
      vi.spyOn(proto, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.getAttribute('role') === 'tab' ? 48 : this.classList.contains('wk-tabs__label') ? 20 : 0
      }),
      vi.spyOn(proto, 'scrollHeight', 'get').mockReturnValue(144),
    ]
    const w = mountTabs({ orientation: 'vertical', modelValue: 'c' })
    await new Promise((r) => setTimeout(r))
    const style = w.find('[role="tablist"]').attributes('style') ?? ''
    // tab 2 → top 96, height 48; the label is 20 high → inset (48 − 20) / 2 − 2 = 12
    expect(style).toContain('--_t: 108px')
    expect(style).toContain('--_b: 12px')
    expect(style).not.toContain('--_l')
    await w.setProps({ variant: 'secondary' })
    await new Promise((r) => setTimeout(r))
    expect(w.find('[role="tablist"]').attributes('style')).toContain('--_t: 96px')
    spies.forEach((sp) => sp.mockRestore())
    w.unmount()
  })

  it('size: sm / md add a class, lg (the M3 default) adds none; vertical defaults icons to inline', () => {
    const icon = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'
    const withIcons = items.map((i) => ({ ...i, icon }))
    expect(mountTabs({ size: 'sm' }).find('.wk-tabs').classes()).toContain('wk-tabs--sm')
    expect(mountTabs({ size: 'md' }).find('.wk-tabs').classes()).toContain('wk-tabs--md')
    const lg = mountTabs().find('.wk-tabs').classes()
    expect(lg.filter((c) => /wk-tabs--(sm|md|lg)$/.test(c))).toEqual([])
    expect(mountTabs({ items: withIcons, orientation: 'vertical' }).find('.wk-tabs').classes()).toContain('wk-tabs--icons-inline')
    expect(mountTabs({ items: withIcons, orientation: 'vertical', iconLayout: 'stacked' }).find('.wk-tabs').classes()).toContain('wk-tabs--icons-stacked')
  })

  it('the indicator does not animate into place on mount (data-settling until the first measurement has painted)', async () => {
    vi.useFakeTimers()
    try {
      const w = mountTabs()
      const list = () => w.find('[role="tablist"]')
      expect(list().attributes('data-settling')).toBe('')
      await vi.advanceTimersByTimeAsync(50)
      expect(list().attributes('data-settling')).toBeUndefined()
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})

