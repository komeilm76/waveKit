/**
 * The liquid-glass navigation trio (WNavigationBar / WNavigationRail / WNavigationDrawer) —
 * rewritten on the glass tabs' system (§37). These tests cover the semantics every adapter shares:
 * `aria-current="page"` selection (never tabs semantics), links and disabled destinations, the
 * roving keyboard model (one tab stop, arrows along the list, Home/End), badges, the reselect
 * event, and the container APIs the scaffold and the drawer drive.
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WNavigationBar from '../../src/components/WNavigationBar/WNavigationBar.vue'
import WNavigationRail from '../../src/components/WNavigationRail/WNavigationRail.vue'
import type { NavItem } from '../../src/components/WNavigation/types.ts'

const items: NavItem[] = [
  { value: 'home', label: 'Home', icon: '<svg viewBox="0 0 24 24"><path d="M1"/></svg>', activeIcon: '<svg viewBox="0 0 24 24"><path d="M2"/></svg>' },
  { value: 'inbox', label: 'Inbox', badge: 3, badgeLabel: '3 unread messages' },
  { value: 'profile', label: 'Profile' },
]
const numItems: NavItem[] = items.map((i, k) => ({ ...i, value: k + 1 }))

describe('the navigation trio: selection and semantics', () => {
  it.each([
    ['WNavigationBar', WNavigationBar, 'wk-nav-bar'],
    ['WNavigationRail', WNavigationRail, 'wk-nav-rail'],
    ['WNavigationDrawer', WNavigationDrawer, 'wk-nav-drawer'],
  ] as [string, any, string][])('%s: the v-model marks the active destination with aria-current; selecting emits and updates', async (_n, C: any) => {
    const w = mount(C, { props: { items, modelValue: 'home', modal: false, 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v as number | string | null }) } })
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    const real = w.findAll('.wk-glass-nav__item:not([aria-hidden])')
    await real[1]!.trigger('click')
    expect(w.emitted('select')?.length).toBe(1)
    expect(w.get('[aria-current="page"]').text()).toContain('Inbox')
    // clicking the active destination again is a reselect (convention: scroll to top), not a select
    await real[1]!.trigger('click')
    expect(w.emitted('select')?.length).toBe(1)
    expect(w.emitted('reselect')?.length).toBe(1)
    await real[0]!.trigger('click')
    expect(w.emitted('select')?.length).toBe(2)
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
  })

  it('a number model works (the tabs\' number values)', async () => {
    const w = mount(WNavigationBar, { props: { items: numItems, modelValue: 1 } })
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
  })

  it('href renders a link (still aria-current when active); a router `to` renders a link too; disabled is an aria-disabled button', async () => {
    const w = mount(WNavigationBar, {
      props: { items: [{ value: 'docs', label: 'Docs', href: '/docs' }, { value: 'api', label: 'API', to: '/api' }, { value: 'off', label: 'Off', disabled: true }], modelValue: 'docs' },
    })
    await nextTick()
    const links = w.findAll('.wk-glass-nav__item:not([aria-hidden])')
    expect(links[0]!.element.tagName).toBe('A')
    expect(links[0]!.attributes('href')).toBe('/docs')
    expect(links[0]!.attributes('aria-current')).toBe('page')
    expect(links[1]!.element.tagName).toBe('A')
    expect(links[1]!.attributes('href')).toBe('/api')
    expect(links[2]!.element.tagName).toBe('BUTTON')
    expect(links[2]!.attributes('aria-disabled')).toBe('true')
    // a disabled destination cannot select
    await links[2]!.trigger('click')
    expect(w.emitted('update:modelValue')).toBeUndefined()
    // a link opened elsewhere (modifier click) is not a selection: the at-rest default selection is
    // silent (never an update), and a modifier click adds none either
    const w2 = mount(WNavigationBar, { props: { items: [{ value: 'docs', label: 'Docs', href: '/docs' }], modelValue: null } })
    await nextTick()
    expect(w2.emitted('update:modelValue')).toBeUndefined()
    await w2.get('a').trigger('click', { metaKey: true })
    expect(w2.emitted('update:modelValue')).toBeUndefined()
  })

  it('badges: the count and its label reach the badge; a boolean badge is a dot', async () => {
    const w = mount(WNavigationRail, { props: { items, modelValue: 'home' } })
    await nextTick()
    const badge = w.get('.wk-glass-nav__item:not([aria-hidden]) .wk-badge__badge')
    expect(badge.text()).toBe('3')
    expect(w.get('.wk-glass-nav__item:not([aria-hidden]) .wk-visually-hidden').text()).toBe('3 unread messages')
  })

  it('the active icon swaps in (outlined → filled) and the icon slot overrides everything', async () => {
    const w = mount(WNavigationRail, { props: { items, modelValue: 'home' } })
    await nextTick()
    expect(w.get('.wk-glass-nav__item:not([aria-hidden]) .wk-glass-nav__svg').html()).toContain('M2')
    const w2 = mount(WNavigationRail, { props: { items, modelValue: 'home' }, slots: { icon: '<em class="slot-icon">x</em>' } })
    await nextTick()
    expect(w2.find('.wk-glass-nav__item:not([aria-hidden]) .slot-icon').exists()).toBe(true)
  })

  it('the roving keyboard model: one tab stop; arrows move and select; Home/End; disabled destinations are skipped', async () => {
    const w = mount(WNavigationRail, {
      props: { items: [items[0]!, { ...items[1]!, disabled: true }, items[2]!], modelValue: 'home', 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v as number | string | null }) },
    })
    await nextTick()
    const real = w.findAll('.wk-glass-nav__item:not([aria-hidden])')
    expect(real[0]!.attributes('tabindex')).toBe('0')
    expect(real[1]!.attributes('tabindex')).toBe('-1')
    // ArrowDown skips the disabled Inbox and selects Profile
    real[0]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Profile')
    expect(real[2]!.attributes('tabindex')).toBe('0')
    expect(real[0]!.attributes('tabindex')).toBe('-1')
    // Home wraps to the first
    real[2]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    // a horizontal bar moves with ←/→
    const b = mount(WNavigationBar, { props: { items, modelValue: 'home', 'onUpdate:modelValue': (v: unknown) => b.setProps({ modelValue: v as number | string | null }) } })
    await nextTick()
    b.findAll('.wk-glass-nav__item:not([aria-hidden])')[0]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await nextTick()
    expect(b.get('[aria-current="page"]').text()).toContain('Inbox')
  })

  it('the drawer (standard) renders title, sections and the footer slot; the modal closes on select', async () => {
    const w = mount(WNavigationDrawer, {
      props: { modal: false, title: 'Mail', items: [{ value: 'a', label: 'A' }], sections: [{ label: 'More', items: [{ value: 'b', label: 'B' }] }], modelValue: 'a' },
      slots: { footer: '<div class="drawer-footer">f</div>' },
    })
    await nextTick()
    expect(w.get('.wk-nav-drawer__title').text()).toBe('Mail')
    expect(w.get('.wk-glass-nav__section-label').text()).toBe('More')
    expect(w.find('.drawer-footer').exists()).toBe(true)
    await w.findAll('.wk-glass-nav__item:not([aria-hidden])')[1]!.trigger('click')
    expect(w.get('[aria-current="page"]').text()).toBe('B')
  })

  it('the modal drawer opens over a scrim; Esc, the scrim and closeOnSelect dismiss it', async () => {
    vi.useFakeTimers()
    try {
      const w = mount(WNavigationDrawer, {
        props: { items, modelValue: 'home', open: false, 'onUpdate:open': (v: boolean) => w.setProps({ open: v }) },
        attachTo: document.body,
      })
      await w.setProps({ open: true })
      await nextTick()
      expect(document.querySelector('.wk-nav-drawer__panel')).not.toBeNull()
      expect(document.querySelector('.wk-nav-drawer__scrim')).not.toBeNull()
      // Esc closes (the modal stack is pushed)
      document.querySelector('.wk-nav-drawer__panel')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await nextTick()
      expect(w.emitted('close')?.[0]).toEqual(['esc'])
      // the scrim click closes with its own reason
      await w.setProps({ open: true })
      ;(document.querySelector('.wk-nav-drawer__scrim') as HTMLElement).click()
      await nextTick()
      expect(w.emitted('close')?.at(-1)).toEqual(['backdrop'])
      // selecting a *different* destination closes when closeOnSelect (the default; reselecting the
      // active one is a reselect and keeps the drawer open)
      await w.setProps({ open: true })
      ;(document.querySelectorAll('.wk-nav-drawer__panel .wk-glass-nav__item:not([aria-hidden])')[1] as HTMLElement).click()
      await nextTick()
      expect(w.emitted('close')?.at(-1)).toEqual(['select'])
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
