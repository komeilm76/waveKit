/**
 * The navigation trio's MODE ISOLATION (the correction to the req-50 glass-only rewrite): the
 * Material (default) mode renders NO glass code — no engine root, no `WGlass`, no glass class,
 * no glass chrome — even under a glass provider; an explicit `glass` prop wins; the glass mode
 * mounts the engine only on a resolved tint. The wrappers resolve the same way as the core, so
 * the chrome and the engine can never disagree.
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WNavigationBar from '../../src/components/WNavigationBar/WNavigationBar.vue'
import WNavigationRail from '../../src/components/WNavigationRail/WNavigationRail.vue'
import type { NavItem } from '../../src/components/WNavigation/types.ts'

const items: NavItem[] = [
  { value: 'home', label: 'Home', icon: '<svg viewBox="0 0 24 24"><path d="M1"/></svg>' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'profile', label: 'Profile' },
]

describe('the navigation trio: mode isolation (Material default vs Liquid Glass)', () => {
  it.each([
    ['WNavigationBar', WNavigationBar, 'wk-nav-bar'],
    ['WNavigationRail', WNavigationRail, 'wk-nav-rail'],
    ['WNavigationDrawer', WNavigationDrawer, 'wk-nav-drawer'],
  ] as [string, any, string][])('%s: the default is MATERIAL — no glass engine, no glass layer, no glass class', async (_n, C: any, root: string) => {
    const w = mount(C, { props: { items, modelValue: 'home', modal: false } })
    await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(false)
    expect(w.find('.wk-glass-layer').exists()).toBe(false)
    expect(w.find('.wk-glass').exists()).toBe(false)
    expect(w.find('.wk-glass-nav__item').exists()).toBe(false)
    // the wrapper chrome is the Material base, not the glass capsule
    expect(w.get('nav').classes()).not.toContain(`${root}--glass`)
    // the destinations are the M3 items, and they work: aria-current + selection
    const real = w.findAll('.wk-nav-item')
    expect(real.length).toBe(3)
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    await real[2]!.trigger('click')
    expect(w.emitted('select')?.length).toBe(1)
    expect(w.get('[aria-current="page"]').text()).toContain('Profile')
  })

  it('glass:false is MATERIAL even under a glass provider (the prop wins — no leak)', async () => {
    const w = mount(defineComponent({ setup: () => () => h(WThemeProvider, { glass: true }, () => h(WNavigationRail, { items, modelValue: 'home', glass: false })) }))
    await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(false)
    expect(w.find('.wk-glass-layer').exists()).toBe(false)
    expect(w.find('.wk-nav-rail').classes()).not.toContain('wk-nav-rail--glass')
    expect(w.findAll('.wk-nav-item').length).toBe(3)
  })

  it.each([
    ['WNavigationBar', WNavigationBar, 'wk-nav-bar'],
    ['WNavigationRail', WNavigationRail, 'wk-nav-rail'],
    ['WNavigationDrawer', WNavigationDrawer, 'wk-nav-drawer'],
  ] as [string, any, string][])('%s: glass:true mounts the engine; the wrapper and the core agree on the mode', async (_n, C: any, root: string) => {
    const w = mount(C, { props: { items, modelValue: 'home', modal: false, glass: true } })
    await nextTick(); await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(true)
    expect(w.findAll('.wk-glass').length).toBeGreaterThanOrEqual(2) // the fixed panel + the floating lens
    expect(w.get('nav').classes()).toContain(`${root}--glass`)
    expect(w.findAll('.wk-glass-nav__item:not([aria-hidden])').length).toBe(3)
  })

  it('the provider’s glass reaches the trio (no per-component prop needed) — and darkness follows the provider too', async () => {
    const w = mount(defineComponent({ setup: () => () => h(WThemeProvider, { glass: 'dark' }, () => h(WNavigationRail, { items, modelValue: 'home' })) }))
    await nextTick(); await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(true)
    expect(w.find('.wk-nav-rail').classes()).toContain('wk-nav-rail--glass')
    // dark glass reaches the panel material
    expect(w.get('.wk-glass-nav__bar').classes()).toContain('wk-glass--dark')
  })

  it('the plain rail’s expansion applies BOTH phases at once (the two-phase morph is glass-only)', async () => {
    const w = mount(WNavigationRail, { props: { items, modelValue: 'home', expanded: false } })
    await nextTick()
    expect(w.get('nav').classes()).not.toContain('wk-nav-rail--expanded')
    await w.setProps({ expanded: true })
    await nextTick()
    // no 260ms content delay on the Material rail: wide (panel) and expanded (rows) land together
    expect(w.get('nav').classes()).toContain('wk-nav-rail--wide')
    expect(w.get('nav').classes()).toContain('wk-nav-rail--expanded')
    expect(w.findAll('.wk-nav-item--inline').length).toBe(3)
  })

  it('the plain keyboard model: one roving tab stop, arrows along the list, disabled skipped', async () => {
    const w = mount(WNavigationRail, { props: { items: [...items.slice(0, 2), { ...items[2]!, disabled: true }], modelValue: 'home' } })
    await nextTick()
    const real = w.findAll('.wk-nav-item')
    expect(real[0]!.attributes('tabindex')).toBe('0')
    expect(real[2]!.attributes('tabindex')).toBe('-1')
    real[0]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Inbox')
    // past the disabled Profile: Home/End skip it too
    real[1]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Inbox')
  })


  it('flipping the mode at runtime: the engine starts and stops cleanly, semantics never drop', async () => {
    const host = defineComponent({
      props: { glass: { type: Boolean as any, default: undefined } },
      setup: (hprops) => () => h(WThemeProvider, { glass: 'light' }, () => h(WNavigationRail, { items, modelValue: 'home', glass: hprops.glass as any })),
    })
    const w = mount(host, { attachTo: document.body, props: { glass: false } })
    await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(false)
    // plain → glass: the engine mounts and measures
    await w.setProps({ glass: true })
    await nextTick(); await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(true)
    expect(w.findAll('.wk-glass').length).toBeGreaterThanOrEqual(2)
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    // glass → plain: the engine unmounts, the M3 items take over and stay selectable
    await w.setProps({ glass: false })
    await nextTick(); await nextTick()
    expect(w.find('.wk-glass-nav').exists()).toBe(false)
    const real = w.findAll('.wk-nav-item')
    await real[1]!.trigger('click')
    expect(w.get('[aria-current="page"]').text()).toContain('Inbox')
    w.unmount()
  })


  it('plain mode starts no springs: selecting never schedules a frame (the glass engine stays off)', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
    const w = mount(WNavigationRail, { props: { items, modelValue: 'home' } })
    await nextTick()
    await w.findAll('.wk-nav-item')[2]!.trigger('click')
    await nextTick()
    expect(raf).not.toHaveBeenCalled()
    w.unmount()
    raf.mockRestore()
  })

  it('the plain drawer: labelled sections, dividers, one selection across groups; the modal sheet is the shared machinery', async () => {
    const w = mount(WNavigationDrawer, {
      props: {
        modal: false,
        title: 'Mail',
        items: [{ value: 'a', label: 'A' }],
        sections: [{ label: 'More', items: [{ value: 'b', label: 'B' }] }],
        modelValue: 'a',
      },
    })
    await nextTick()
    expect(w.get('.wk-nav-drawer__title').text()).toBe('Mail')
    expect(w.get('.wk-nav-items__section-label').text()).toBe('More')
    expect(w.find('.wk-nav-items__divider').exists()).toBe(true)
    expect(w.findAll('.wk-nav-item').length).toBe(2)
    expect(w.find('.wk-glass-nav').exists()).toBe(false)
  })
})
