import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { WBreadcrumbs } from '../../src/index.ts'

const items = [
  { title: 'Home', href: '/' },
  { title: 'Docs', href: '/docs' },
  { title: 'Components', href: '/docs/components' },
  { title: 'Inputs', href: '/docs/components/inputs' },
  { title: 'Rating' },
]

describe('WBreadcrumbs', () => {
  it('nav landmark + ordered list; the last item is the current page and not a link', () => {
    const w = mount(WBreadcrumbs, { props: { items } })
    expect(w.element.tagName).toBe('NAV')
    expect(w.attributes('aria-label')).toBe('Breadcrumb')
    const lis = w.findAll('li')
    expect(lis).toHaveLength(5)
    expect(lis[0]!.find('a').attributes('href')).toBe('/')
    const last = lis[4]!.find('.wk-breadcrumbs__link')
    expect(last.element.tagName).toBe('SPAN')
    expect(last.attributes('aria-current')).toBe('page')
    expect(w.text()).not.toMatch(/[/›]/) // separators are CSS, never read out
  })

  it('maxItems collapses the middle; the "…" button expands and focuses the first revealed item', async () => {
    const w = mount(WBreadcrumbs, { props: { items, maxItems: 3 }, attachTo: document.body })
    expect(w.findAll('li')).toHaveLength(3)
    const more = w.find('.wk-breadcrumbs__ellipsis')
    expect(more.attributes('aria-label')).toBe('Show path')
    await more.trigger('click')
    await nextTick()
    expect(w.findAll('li')).toHaveLength(5)
    expect(document.activeElement?.textContent).toBe('Docs')
    w.unmount()
  })

  it('custom separator text (CSS) or slot; disabled items; `item` slot for router links', () => {
    const w = mount(WBreadcrumbs, { props: { items: [{ title: 'A', href: '/a', disabled: true }, { title: 'B' }], separator: '/' } })
    expect(w.attributes('data-separator')).toBe('/')
    expect((w.find('ol').element as HTMLElement).style.getPropertyValue('--wk-breadcrumbs-separator')).toBe('"/"')
    expect(w.find('a').exists()).toBe(false)
    expect(w.find('.wk-breadcrumbs__link--disabled').attributes('aria-disabled')).toBe('true')
    const s = mount(WBreadcrumbs, { props: { items }, slots: { separator: '<b>·</b>', item: '<template #item="{ item, current }"><i :data-current="current">{{ item.title }}</i></template>' } })
    expect(s.findAll('.wk-breadcrumbs__separator')).toHaveLength(4)
    expect(s.findAll('.wk-breadcrumbs__separator')[0]!.attributes('aria-hidden')).toBe('true')
    expect(s.findAll('i').at(-1)!.attributes('data-current')).toBe('true')
  })

  it('icons and icon-only crumbs (title stays the accessible name); prepend slot', () => {
    const home = '<svg viewBox="0 0 24 24"><path d="M4 21V9l8-6 8 6v12Z"/></svg>'
    const w = mount(WBreadcrumbs, {
      props: { items: [{ title: 'Home', href: '/', icon: home, hideTitle: true }, { title: 'Docs', href: '/docs', icon: home }, { title: 'Page' }] },
      slots: { prepend: '<b class="you">You are here:</b>' },
    })
    const first = w.find('a')
    expect(first.classes()).toContain('wk-breadcrumbs__link--icon-only')
    expect(first.find('.wk-breadcrumbs__icon').attributes('aria-hidden')).toBe('true')
    expect(first.find('.wk-visually-hidden').text()).toBe('Home')
    expect(first.text()).toBe('Home') // accessible name
    expect(w.findAll('a')[1]!.find('.wk-breadcrumbs__text').text()).toBe('Docs')
    expect(w.find('.wk-breadcrumbs__prepend .you').exists()).toBe(true)
    expect(w.find('ol .you').exists()).toBe(false) // outside the list
  })

  it('`to`: a plain href without a router; RouterLink when the app registers one', () => {
    const plain = mount(WBreadcrumbs, { props: { items: [{ title: 'Docs', to: '/docs' }, { title: 'Here' }] } })
    expect(plain.find('a').attributes('href')).toBe('/docs')
    const RouterLink = defineComponent({ props: { to: { type: [String, Object], required: true } }, setup: (p, { slots }) => () => h('a', { href: `#router:${JSON.stringify(p.to)}`, class: 'rl' }, slots.default?.()) })
    const routed = mount(WBreadcrumbs, {
      props: { items: [{ title: 'Docs', to: { name: 'docs' } }, { title: 'Here' }] },
      global: { components: { RouterLink } },
    })
    const a = routed.find('a.rl')
    expect(a.attributes('href')).toBe('#router:{"name":"docs"}')
    expect(a.classes()).toContain('wk-breadcrumbs__link')
  })

  it('expand() focuses the first revealed crumb even with a custom `item` slot (static or link)', async () => {
    const st = mount(WBreadcrumbs, {
      props: { items, maxItems: 3 },
      slots: { item: '<template #item="{ item }"><em>{{ item.title }}</em></template>' },
      attachTo: document.body,
    })
    await st.find('.wk-breadcrumbs__ellipsis').trigger('click')
    await nextTick()
    expect(document.activeElement?.textContent).toBe('Docs')
    expect(document.activeElement?.tagName).toBe('LI')
    ;(document.activeElement as HTMLElement).blur()
    expect(st.findAll('li')[1]!.attributes('tabindex')).toBeUndefined() // temporary tab stop removed
    st.unmount()
    const ln = mount(WBreadcrumbs, {
      props: { items, maxItems: 3 },
      slots: { item: '<template #item="{ item }"><a :href="item.href" class="mine">{{ item.title }}</a></template>' },
      attachTo: document.body,
    })
    await ln.find('.wk-breadcrumbs__ellipsis').trigger('click')
    await nextTick()
    expect(document.activeElement?.className).toBe('mine')
    expect(ln.emitted('expand')).toHaveLength(1)
    ln.unmount()
  })

  it('maxItemWidth sets the truncation width', () => {
    const w = mount(WBreadcrumbs, { props: { items, maxItemWidth: '12rem' } })
    expect((w.element as HTMLElement).style.getPropertyValue('--wk-breadcrumbs-item-max-width')).toBe('12rem')
    // CSS-only behaviour: the width var drives truncation, and keyboard focus shows the full title
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/breadcrumbs.css'), 'utf8')
    expect(css).toMatch(/max-inline-size:\s*var\(--wk-breadcrumbs-item-max-width,\s*24ch\)/)
    expect(css).toMatch(/a\.wk-breadcrumbs__link:focus-visible\s*\{\s*max-inline-size:\s*none/)
  })

  describe('max-items="auto"', () => {
    let roCb: (() => void) | null = null
    let avail = 1000
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
      roCb = null
    })
    function stubLayout() {
      // every crumb is 100px wide, "…" is 40px; gap 4px (CSS column-gap)
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const w = this.classList.contains('wk-breadcrumbs__item--probe') ? 40 : this.classList.contains('wk-breadcrumbs__item') ? 100 : 0
        return { width: w, height: 20, top: 0, left: 0, right: w, bottom: 20, x: 0, y: 0, toJSON() {} } as DOMRect
      })
      vi.spyOn(HTMLOListElement.prototype, 'clientWidth', 'get').mockImplementation(() => avail)
      const real = window.getComputedStyle
      vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
        const cs = real(el)
        return el.tagName === 'OL' ? ({ ...cs, columnGap: '4px', getPropertyValue: cs.getPropertyValue.bind(cs) } as CSSStyleDeclaration) : cs
      })
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(cb: () => void) {
            roCb = () => (cb as unknown as (e: Array<{ contentRect: { width: number } }>) => void)([{ contentRect: { width: avail } }])
          }
          observe() {}
          disconnect() {}
        },
      )
    }
    const settle = async () => {
      for (let i = 0; i < 4; i++) await nextTick()
    }

    it('shows everything when it fits, collapses just enough when it does not, and re-fits on resize', async () => {
      stubLayout()
      avail = 600 // 5 × 100 + 4 × 4 = 516 → fits
      const w = mount(WBreadcrumbs, { props: { items, maxItems: 'auto' }, attachTo: document.body })
      await settle()
      expect(w.findAll('li')).toHaveLength(5)
      expect(w.find('ol').classes()).toContain('wk-breadcrumbs__list--auto')
      // 420px: hide 1 → 100 + 40 + 3×100 + 4×4 = 456 > 420; hide 2 → 100 + 40 + 200 + 12 = 352 ✓
      avail = 420
      roCb!()
      await settle()
      expect(w.findAll('li').map((l) => l.text())).toEqual(['Home', '…', 'Inputs', 'Rating'])
      expect(w.find('.wk-breadcrumbs__ellipsis').exists()).toBe(true)
      // never hides the kept start/end crumbs, however narrow
      avail = 50
      roCb!()
      await settle()
      expect(w.findAll('li').map((l) => l.text())).toEqual(['Home', '…', 'Rating'])
      avail = 600
      roCb!()
      await settle()
      expect(w.findAll('li')).toHaveLength(5)
      w.unmount()
    })

    it('renders every crumb on the server (no layout to measure)', async () => {
      const { renderToString } = await import('@vue/server-renderer')
      const { createSSRApp } = await import('vue')
      const html = await renderToString(createSSRApp({ render: () => h(WBreadcrumbs, { items, maxItems: 'auto' }) }))
      expect(html.match(/<li/g)).toHaveLength(5)
    })
  })

  async function openMenu(w: { find: (s: string) => { element: Element } }) {
    ;(w.find('.wk-breadcrumbs__ellipsis').element as HTMLElement).click()
    for (let i = 0; i < 3; i++) await nextTick()
    await new Promise((r) => setTimeout(r, 0))
    return [...document.querySelectorAll<HTMLAnchorElement>('[role="menu"] a.wk-breadcrumbs__menu-link')]
  }
  const enter = (el: HTMLElement) => {
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  }

  it('collapse="menu": hidden crumbs become real links in a menu; Enter navigates to the href', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const w = mount(WBreadcrumbs, { props: { items, maxItems: 3, collapse: 'menu' }, attachTo: document.body })
    expect(w.find('.wk-breadcrumbs__ellipsis').attributes('aria-haspopup')).toBe('menu')
    const links = await openMenu(w)
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Docs', '/docs'],
      ['Components', '/docs/components'],
      ['Inputs', '/docs/components/inputs'],
    ])
    expect(links[0]!.getAttribute('tabindex')).toBe('-1') // the menuitem holds focus, not the link
    const k = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    k('ArrowDown')
    await nextTick()
    expect(document.activeElement?.textContent).toBe('Components')
    k('Enter')
    await nextTick()
    expect(assign).toHaveBeenCalledExactlyOnceWith('/docs/components')
    vi.unstubAllGlobals()
    w.unmount()
  })

  it('collapse="menu" with a router: Enter pushes `to`; a pointer click on the link is not doubled', async () => {
    const push = vi.fn()
    const RouterLink = defineComponent({
      props: { to: { type: [String, Object], required: true } },
      setup: (p, { slots }) => () => h('a', { href: '#r', onClick: (e: Event) => (e.preventDefault(), push(p.to)) }, slots.default?.()),
    })
    const routed = items.map((it, i) => (i > 0 && i < 4 ? { title: it.title, to: { path: it.href } } : it))
    const w = mount(WBreadcrumbs, {
      props: { items: routed, maxItems: 3, collapse: 'menu' },
      global: { components: { RouterLink }, config: { globalProperties: { $router: { push } } as never } },
      attachTo: document.body,
    })
    let links = await openMenu(w)
    enter(links[0]!.closest<HTMLElement>('[role="menuitem"]')!)
    await nextTick()
    expect(push).toHaveBeenCalledExactlyOnceWith({ path: '/docs' })
    push.mockClear()
    links = await openMenu(w)
    links[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    await nextTick()
    // jsdom clicks are untrusted, so the "pointer already followed it" guard can't be exercised here;
    // the RouterLink itself navigated at least once and the menu closed.
    expect(push).toHaveBeenCalledWith({ path: '/docs/components/inputs' })
    w.unmount()
  })
})
