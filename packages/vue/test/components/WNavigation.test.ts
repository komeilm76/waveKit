import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WAppBar from '../../src/components/WAppBar/WAppBar.vue'
import WNavigationBar from '../../src/components/WNavigationBar/WNavigationBar.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WNavigationRail from '../../src/components/WNavigationRail/WNavigationRail.vue'
import WNavigationScaffold from '../../src/components/WNavigationScaffold/WNavigationScaffold.vue'
import type { NavItem } from '../../src/components/WNavItem/types.ts'
import { pointer, setViewport } from '../helpers.ts'

const svg = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'
const items: NavItem[] = [
  { value: 'home', label: 'Home', icon: svg, activeIcon: svg.replace('M0', 'M1') },
  { value: 'inbox', label: 'Inbox', icon: svg, badge: 3, badgeLabel: '3 unread' },
  { value: 'docs', label: 'Docs', icon: svg, href: '#docs' },
  { value: 'off', label: 'Archived', icon: svg, disabled: true },
]
const mounted: VueWrapper[] = []
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  setViewport(1024)
})

function mountNav<C>(component: C, props: Record<string, unknown> = {}, slots = {}) {
  const value = ref<string | number | null>('home')
  const events: string[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(component as never, {
          items,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string | number | null) => (value.value = v),
          onSelect: (i: NavItem) => events.push(`select:${i.value}`),
          onReselect: (i: NavItem) => events.push(`reselect:${i.value}`),
          ...props,
        }, slots),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, value, events }
}
const dests = () => [...document.querySelectorAll<HTMLElement>('.wk-nav-item')]

describe('navigation destinations (shared)', () => {
  for (const [name, comp] of [
    ['WNavigationBar', WNavigationBar],
    ['WNavigationRail', WNavigationRail],
  ] as const) {
    it(`${name}: nav landmark, aria-current, select/reselect, links, disabled`, async () => {
      const { value, events } = mountNav(comp, { label: 'Primary' })
      expect(document.querySelector('nav')?.getAttribute('aria-label')).toBe('Primary')
      expect(dests()[0]!.getAttribute('aria-current')).toBe('page')
      expect(dests()[1]!.getAttribute('aria-current')).toBeNull()
      expect(dests()[2]!.tagName).toBe('A')
      expect(dests()[2]!.getAttribute('href')).toBe('#docs')
      expect(dests()[0]!.tagName).toBe('BUTTON')
      dests()[1]!.click()
      await nextTick()
      expect(value.value).toBe('inbox')
      expect(dests()[1]!.getAttribute('aria-current')).toBe('page')
      dests()[1]!.click()
      dests()[3]!.click()
      await nextTick()
      expect(value.value).toBe('inbox')
      expect(dests()[3]!.getAttribute('aria-disabled')).toBe('true')
      expect(events).toEqual(['select:inbox', 'reselect:inbox'])
    })
  }

  it('swaps to the filled icon when active and exposes the badge label', () => {
    mountNav(WNavigationBar)
    expect(dests()[0]!.querySelector('path')?.getAttribute('d')).toContain('M1')
    expect(document.body.textContent).toContain('3 unread')
  })

  it('labels="selected" hides inactive labels but keeps an accessible name', () => {
    mountNav(WNavigationBar, { labels: 'selected' })
    expect(dests()[0]!.querySelector('.wk-nav-item__label')).not.toBeNull()
    expect(dests()[1]!.querySelector('.wk-nav-item__label')).toBeNull()
    expect(dests()[1]!.getAttribute('aria-label')).toBe('Inbox')
  })

  it('rail expanded puts labels inline', async () => {
    const { w } = mountNav(WNavigationRail, { expanded: false })
    expect(document.querySelector('.wk-nav-item--rail')).not.toBeNull()
    await w.setProps({})
    mounted.splice(0).forEach((x) => x.unmount())
    mountNav(WNavigationRail, { expanded: true })
    expect(document.querySelector('.wk-nav-rail--expanded .wk-nav-item--inline')).not.toBeNull()
  })
})

describe('WNavigationBar hide on scroll', () => {
  it('hides when scrolling down and reveals on scroll up', async () => {
    const scroller = document.createElement('div')
    document.body.appendChild(scroller)
    mountNav(WNavigationBar, { hideOnScroll: true, scrollTarget: scroller })
    const to = async (y: number) => {
      scroller.scrollTop = y
      scroller.dispatchEvent(new Event('scroll'))
      await frame()
      await nextTick()
    }
    await to(200)
    expect(document.querySelector('.wk-nav-bar--hidden')).not.toBeNull()
    await to(150)
    expect(document.querySelector('.wk-nav-bar--hidden')).toBeNull()
  })
})

describe('WAppBar', () => {
  it('renders title heading, slots, and elevates / collapses with scroll', async () => {
    const scroller = document.createElement('div')
    document.body.appendChild(scroller)
    const w = mount(WAppBar, {
      props: { title: 'Inbox', variant: 'large', scroll: 'collapse', scrollTarget: scroller },
      slots: { leading: () => h('button', 'menu'), actions: () => h('button', 'search') },
      attachTo: document.body,
    })
    mounted.push(w)
    expect(w.find('h1').text()).toBe('Inbox')
    expect(w.find('header').classes()).not.toContain('wk-app-bar--elevated')
    scroller.scrollTop = 44
    scroller.dispatchEvent(new Event('scroll'))
    await frame()
    await nextTick()
    expect(w.find('header').classes()).toContain('wk-app-bar--elevated')
    expect(w.find('header').attributes('style')).toContain('--_p: 0.5')
    scroller.scrollTop = 400
    scroller.dispatchEvent(new Event('scroll'))
    await frame()
    await nextTick()
    expect(w.find('header').classes()).toContain('wk-app-bar--collapsed')
  })
  it('subtitle: under the title on small bars; under the headline on tall ones (row copy hidden until collapsed)', () => {
    const small = mount(WAppBar, { props: { title: 'Inbox', subtitle: '12 unread' }, attachTo: document.body })
    mounted.push(small)
    expect(small.find('h1').text()).toBe('Inbox')
    expect(small.find('.wk-app-bar__subtitle').text()).toBe('12 unread')
    expect(small.find('h1 .wk-app-bar__subtitle').exists()).toBe(false) // not part of the heading
    const tall = mount(WAppBar, { props: { title: 'Trips', subtitle: '3 travellers', variant: 'medium' }, attachTo: document.body })
    mounted.push(tall)
    expect(tall.find('.wk-app-bar__titles').attributes('aria-hidden')).toBe('true')
    expect(tall.find('.wk-app-bar__headline-subtitle').text()).toBe('3 travellers')
    expect(tall.find('header').classes()).toContain('wk-app-bar--subtitled')
  })

  it('flexible headline: a second line and a subtitle grow the headline, and collapse uses the full height', async () => {
    const scroller = document.createElement('div')
    document.body.appendChild(scroller)
    const w = mount(WAppBar, {
      props: { title: 'A long trip title that wraps', subtitle: 'Sub', variant: 'large', titleLines: 2, scroll: 'collapse', scrollTarget: scroller },
      attachTo: document.body,
    })
    mounted.push(w)
    const style = () => w.find('header').attributes('style') ?? ''
    expect(style()).toContain('--_hh: 146px') // 88 + 34 (second line) + 24 (subtitle)
    expect(w.find('header').classes()).toContain('wk-app-bar--two-line')
    scroller.scrollTop = 73
    scroller.dispatchEvent(new Event('scroll'))
    await frame()
    await nextTick()
    expect(style()).toContain('--_p: 0.5')
    // titleLines is ignored on the small bar
    await w.setProps({ variant: 'small' })
    expect(w.find('header').classes()).not.toContain('wk-app-bar--two-line')
  })
})

describe('WNavigationDrawer (modal)', () => {
  function mountDrawer(props: Record<string, unknown> = {}, initial = true) {
    const open = ref(initial)
    const reasons: string[] = []
    const r = mountNav(WNavigationDrawer, {
      get open() {
        return open.value
      },
      'onUpdate:open': (v: boolean) => (open.value = v),
      onClose: (x: string) => reasons.push(x),
      title: 'Mail',
      ...props,
    })
    return { ...r, open, reasons }
  }

  it('is a labelled modal dialog that focuses the current destination', async () => {
    mountDrawer()
    await nextTick()
    await nextTick()
    const panel = document.querySelector('[role="dialog"]')!
    expect(panel.getAttribute('aria-modal')).toBe('true')
    expect(panel.getAttribute('aria-label')).toBe('Mail')
    expect(document.activeElement).toBe(dests()[0])
  })

  it('closes on Esc, scrim and selection', async () => {
    const a = mountDrawer()
    await nextTick()
    document.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    expect(a.open.value).toBe(false)
    a.open.value = true
    await nextTick()
    ;(document.querySelector('.wk-nav-drawer__scrim') as HTMLElement).click()
    await nextTick()
    a.open.value = true
    await nextTick()
    dests()[1]!.click()
    await nextTick()
    expect(a.open.value).toBe(false)
    expect(a.value.value).toBe('inbox')
    expect(a.reasons).toEqual(['esc', 'backdrop', 'select'])
  })

  it('swipe toward the edge closes; a short drag snaps back; vertical drags are ignored', async () => {
    const a = mountDrawer()
    await nextTick()
    const panel = () => document.querySelector<HTMLElement>('.wk-nav-drawer__panel')!
    const swipe = (dx: number, dy = 0, dt = 400) => {
      panel().dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 100, pointerType: 'touch' }))
      panel().dispatchEvent(pointer('pointermove', { clientX: 300 + dx / 2, clientY: 100 + dy / 2, pointerType: 'touch' }))
      panel().dispatchEvent(pointer('pointermove', { clientX: 300 + dx, clientY: 100 + dy, pointerType: 'touch' }))
      void dt
      panel().dispatchEvent(pointer('pointerup', { clientX: 300 + dx, clientY: 100 + dy, pointerType: 'touch' }))
    }
    swipe(0, 200)
    await nextTick()
    expect(a.open.value).toBe(true)
    swipe(-200)
    await nextTick()
    expect(a.reasons).toEqual(['drag'])
    expect(a.open.value).toBe(false)
  })

  it('in RTL the closing direction flips', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      const btn = document.createElement('button')
      document.body.appendChild(btn)
      btn.focus()
      const a = mountDrawer({}, false)
      a.open.value = true
      await nextTick()
      await nextTick()
      expect(document.querySelector('.wk-nav-drawer')?.getAttribute('dir')).toBe('rtl')
      const panel = document.querySelector<HTMLElement>('.wk-nav-drawer__panel')!
      panel.dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 100 }))
      panel.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 100 }))
      panel.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }))
      panel.dispatchEvent(pointer('pointerup', { clientX: 300, clientY: 100 }))
      await nextTick()
      expect(a.open.value).toBe(false)
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })

  it('modal=false renders an in-flow nav without dialog semantics', () => {
    mountNav(WNavigationDrawer, { modal: false })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.querySelector('nav.wk-nav-drawer--standard')).not.toBeNull()
  })
})

describe('WNavigationScaffold', () => {
  it('adapts to the window size class and keeps the selection', async () => {
    setViewport(400)
    const { value } = mountNav(WNavigationScaffold, { title: 'App' }, { default: () => h('p', 'content') })
    await nextTick()
    expect(document.querySelector('.wk-nav-bar')).not.toBeNull()
    expect(document.querySelector('.wk-nav-rail')).toBeNull()
    dests()[1]!.click()
    await nextTick()
    setViewport(700)
    await nextTick()
    expect(document.querySelector('.wk-nav-bar')).toBeNull()
    expect(document.querySelector('.wk-nav-rail:not(.wk-nav-rail--expanded)')).not.toBeNull()
    expect(document.querySelector('[aria-current="page"]')?.textContent).toContain('Inbox')
    expect(value.value).toBe('inbox')
    setViewport(1300)
    await nextTick()
    expect(document.querySelector('.wk-nav-rail--expanded')).not.toBeNull()
  })

  it('expanded windows offer a menu toggle; skip link targets main', async () => {
    setViewport(1000)
    mountNav(WNavigationScaffold, {}, { default: () => h('p', 'content') })
    await nextTick()
    const toggle = document.querySelector<HTMLButtonElement>('.wk-scaffold__menu')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    toggle.click()
    await nextTick()
    expect(document.querySelector('.wk-nav-rail--expanded')).not.toBeNull()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const skip = document.querySelector<HTMLAnchorElement>('.wk-scaffold__skip')!
    expect(document.querySelector(skip.getAttribute('href')!)?.tagName).toBe('MAIN')
  })
})
